/**
 * Inventory domain service (FR-13, FR-14). Story 3.3 adds the read side (the
 * stock view); Stories 3.4 (reserve/consume/release engine) and 3.5 (manual
 * correction) extend this file with the row-locked mutators. Only `src/modules/*`
 * may touch Prisma (AD-2).
 *
 * The invariant Total = Available + Reserved (with Available ≥ 0, Reserved ≥ 0)
 * is owned by this service (AD-3). The read side surfaces the three counters and
 * a low-stock flag; it never mutates.
 */
import { prisma } from '@/lib/db';
import { archiveWhere } from '@/lib/db/archive';
import { isEquipmentCategory, type EquipmentCategoryValue } from '@/lib/schemas';
import { recordActivity } from '@/modules/activity/activity.service';
import { Prisma, type EquipmentCategory } from '@prisma/client';

export const DEFAULT_INVENTORY_PAGE_SIZE = 20;

export interface InventoryRow {
  equipmentId: string;
  manufacturer: string;
  model: string;
  category: EquipmentCategoryValue;
  total: number;
  available: number;
  reserved: number;
  lowStockThreshold: number | null;
  /** True when a threshold is set and Available is at or below it. */
  lowStock: boolean;
}

export interface InventoryListQuery {
  category?: string;
  lowStockOnly?: boolean;
  page?: number;
  pageSize?: number;
  /**
   * Global low-stock fallback (FR-27): applied to models with no per-item
   * threshold. Omit or pass a negative value to disable the fallback.
   */
  defaultLowStockThreshold?: number;
}

export interface InventoryListResult {
  rows: InventoryRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  category: EquipmentCategoryValue | null;
  lowStockOnly: boolean;
  /** True when there is no equipment at all (drives the guided empty state). */
  catalogEmpty: boolean;
}

/**
 * A model is low on stock when its effective threshold is set and Available ≤ it.
 * The effective threshold is the per-item value, or the global fallback (FR-27)
 * when the item has none.
 */
function isLowStock(
  available: number,
  threshold: number | null,
  fallback: number | null,
): boolean {
  const effective = threshold ?? fallback;
  return effective != null && available <= effective;
}

/**
 * Stock view (FR-13, UX-DR8). Lists live counters for every non-archived model,
 * newest-lowest-available first so reorder candidates surface. Optional category
 * and low-stock filters; server-paginated (UX-DR3). Archived models are hidden
 * from the stock view like the catalog default (AD-10).
 */
export async function listInventoryPage(
  query: InventoryListQuery = {},
): Promise<InventoryListResult> {
  const pageSize =
    query.pageSize && query.pageSize > 0 && query.pageSize <= 100
      ? Math.floor(query.pageSize)
      : DEFAULT_INVENTORY_PAGE_SIZE;

  const category = isEquipmentCategory(query.category) ? query.category : null;
  const lowStockOnly = Boolean(query.lowStockOnly);
  const fallback =
    typeof query.defaultLowStockThreshold === 'number' && query.defaultLowStockThreshold >= 0
      ? Math.floor(query.defaultLowStockThreshold)
      : null;

  // Low-stock is `available <= effective threshold`. A per-item threshold is a
  // raw column comparison (Prisma cannot compare two columns in a `where`); the
  // global fallback (FR-27) covers items with no per-item threshold.
  const lowStockFilter: Prisma.EquipmentWhereInput = lowStockOnly
    ? {
        inventoryItem: {
          is: {
            OR: [
              {
                lowStockThreshold: { not: null },
                available: { lte: prisma.inventoryItem.fields.lowStockThreshold },
              },
              ...(fallback != null
                ? [{ lowStockThreshold: null, available: { lte: fallback } }]
                : []),
            ],
          },
        },
      }
    : {};

  const where: Prisma.EquipmentWhereInput = {
    ...archiveWhere(false),
    ...(category ? { category: category as EquipmentCategory } : {}),
    ...lowStockFilter,
  };

  const catalogEmpty = (await prisma.equipment.count({ where: archiveWhere(false) })) === 0;
  const total = await prisma.equipment.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Math.floor(query.page ?? 1)), pageCount);

  const records = await prisma.equipment.findMany({
    where,
    orderBy: [{ manufacturer: 'asc' }, { model: 'asc' }],
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      manufacturer: true,
      model: true,
      category: true,
      inventoryItem: {
        select: { total: true, available: true, reserved: true, lowStockThreshold: true },
      },
    },
  });

  const rows: InventoryRow[] = records.map((e) => {
    const inv = e.inventoryItem;
    const total = inv?.total ?? 0;
    const available = inv?.available ?? 0;
    const reserved = inv?.reserved ?? 0;
    const lowStockThreshold = inv?.lowStockThreshold ?? null;
    return {
      equipmentId: e.id,
      manufacturer: e.manufacturer,
      model: e.model,
      category: e.category as EquipmentCategoryValue,
      total,
      available,
      reserved,
      lowStockThreshold,
      lowStock: isLowStock(available, lowStockThreshold, fallback),
    };
  });

  return { rows, total, page, pageSize, pageCount, category, lowStockOnly, catalogEmpty };
}

/* ── Stock mutation engine (FR-14, AD-3, NFR-2/6) ─────────────────────────────
 * The InventoryService is the sole mutator of the three counters. Every mutation
 * runs in a transaction that first takes a `SELECT … FOR UPDATE` row lock on the
 * InventoryItem, so concurrent reserve/consume/release on the same item are
 * serialized (no lost updates under Read Committed). The invariant
 * Total = Available + Reserved, Available ≥ 0, Reserved ≥ 0 is re-asserted before
 * every write. Idempotency is keyed on the caller's reservation id via the
 * InventoryReservation ledger.
 */

/** Base error for stock mutations. */
export class InventoryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InventoryError';
  }
}

/** Not enough Available to satisfy a reservation — retryable by the caller. */
export class InventoryShortfallError extends InventoryError {
  readonly retryable = true;
  constructor(
    readonly requested: number,
    readonly available: number,
  ) {
    super(`Insufficient stock: requested ${requested}, available ${available}.`);
    this.name = 'InventoryShortfallError';
  }
}

export interface MutationResult {
  /** False when the call was a no-op (idempotent repeat), true when it changed state. */
  applied: boolean;
  total: number;
  available: number;
  reserved: number;
}

/** Throws if a would-be write violates the AD-3 invariants (defensive guard). */
function assertInvariant(total: number, available: number, reserved: number): void {
  if (available < 0 || reserved < 0 || total !== available + reserved) {
    throw new InventoryError(
      `Invariant violation: total=${total}, available=${available}, reserved=${reserved}.`,
    );
  }
}

/** Take a row lock on the InventoryItem so all counter mutations serialize. */
async function lockItem(tx: Prisma.TransactionClient, inventoryItemId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "InventoryItem" WHERE id = ${inventoryItemId} FOR UPDATE`;
}

/**
 * Reserve `quantity` on an item within an existing transaction (FR-14). The
 * caller must already be inside `prisma.$transaction`; this lets a project
 * workflow reserve for every line and change status atomically (Story 2.5).
 * Moves Available → Reserved. Idempotent by `reservationId`. Rejects with a
 * retryable `InventoryShortfallError` (no write) when Available is insufficient.
 */
export async function reserveTx(
  tx: Prisma.TransactionClient,
  inventoryItemId: string,
  reservationId: string,
  quantity: number,
  actorId?: string | null,
): Promise<MutationResult> {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new InventoryError('Reservation quantity must be a positive whole number.');
  }
  await lockItem(tx, inventoryItemId);
  const item = await tx.inventoryItem.findUnique({ where: { id: inventoryItemId } });
  if (!item) throw new InventoryError('Inventory item not found.');

  // Idempotency: the reservation id has already been recorded — no-op.
  const existing = await tx.inventoryReservation.findUnique({ where: { id: reservationId } });
  if (existing) {
    return { applied: false, total: item.total, available: item.available, reserved: item.reserved };
  }

  if (item.available < quantity) {
    throw new InventoryShortfallError(quantity, item.available);
  }

  const available = item.available - quantity;
  const reserved = item.reserved + quantity;
  assertInvariant(item.total, available, reserved);

  await tx.inventoryItem.update({ where: { id: inventoryItemId }, data: { available, reserved } });
  await tx.inventoryReservation.create({
    data: { id: reservationId, inventoryItemId, quantity, status: 'Active' },
  });
  await recordActivity(tx, {
    actorId,
    action: 'inventory.reserve',
    entityType: 'InventoryItem',
    entityId: inventoryItemId,
    detail: { reservationId, quantity },
  });
  return { applied: true, total: item.total, available, reserved };
}

/**
 * Reserve *up to* `quantity` on an item within an existing transaction — the
 * non-blocking variant used by the procurement flow. Reserves
 * min(quantity, Available) and reports how much was applied; reserving 0 (item
 * out of stock) is a quiet no-op. Idempotent by `reservationId` like `reserveTx`.
 */
export async function reserveUpToTx(
  tx: Prisma.TransactionClient,
  inventoryItemId: string,
  reservationId: string,
  quantity: number,
  actorId?: string | null,
): Promise<MutationResult & { reservedQuantity: number }> {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new InventoryError('Reservation quantity must be a positive whole number.');
  }
  await lockItem(tx, inventoryItemId);
  const item = await tx.inventoryItem.findUnique({ where: { id: inventoryItemId } });
  if (!item) throw new InventoryError('Inventory item not found.');

  const existing = await tx.inventoryReservation.findUnique({ where: { id: reservationId } });
  if (existing) {
    return {
      applied: false,
      total: item.total,
      available: item.available,
      reserved: item.reserved,
      reservedQuantity: existing.status === 'Active' ? existing.quantity : 0,
    };
  }

  const take = Math.min(quantity, item.available);
  if (take <= 0) {
    return {
      applied: false,
      total: item.total,
      available: item.available,
      reserved: item.reserved,
      reservedQuantity: 0,
    };
  }

  const available = item.available - take;
  const reserved = item.reserved + take;
  assertInvariant(item.total, available, reserved);

  await tx.inventoryItem.update({ where: { id: inventoryItemId }, data: { available, reserved } });
  await tx.inventoryReservation.create({
    data: { id: reservationId, inventoryItemId, quantity: take, status: 'Active' },
  });
  await recordActivity(tx, {
    actorId,
    action: 'inventory.reserve',
    entityType: 'InventoryItem',
    entityId: inventoryItemId,
    detail: { reservationId, quantity: take, requested: quantity, partial: take < quantity },
  });
  return { applied: true, total: item.total, available, reserved, reservedQuantity: take };
}

/**
 * Reserve `quantity` on an item (FR-14), running its own row-locked transaction.
 */
export function reserve(
  inventoryItemId: string,
  reservationId: string,
  quantity: number,
  actorId?: string | null,
): Promise<MutationResult> {
  return prisma.$transaction((tx) => reserveTx(tx, inventoryItemId, reservationId, quantity, actorId));
}

/**
 * Consume a live reservation within an existing transaction (FR-14). Decrements
 * Reserved and Total together. Idempotent: consuming an already-consumed
 * reservation is a no-op. Consuming a released reservation is an error.
 */
export async function consumeTx(
  tx: Prisma.TransactionClient,
  reservationId: string,
  actorId?: string | null,
): Promise<MutationResult> {
  const pointer = await tx.inventoryReservation.findUnique({ where: { id: reservationId } });
  if (!pointer) throw new InventoryError('No reservation to consume.');

  await lockItem(tx, pointer.inventoryItemId);
  // Re-read under the lock so the status decision is authoritative.
  const res = await tx.inventoryReservation.findUnique({ where: { id: reservationId } });
  const item = await tx.inventoryItem.findUnique({ where: { id: pointer.inventoryItemId } });
  if (!res || !item) throw new InventoryError('Inventory item not found.');

  if (res.status === 'Consumed') {
    return { applied: false, total: item.total, available: item.available, reserved: item.reserved };
  }
  if (res.status === 'Released') {
    throw new InventoryError('Cannot consume a released reservation.');
  }

  const reserved = item.reserved - res.quantity;
  const total = item.total - res.quantity;
  assertInvariant(total, item.available, reserved);

  await tx.inventoryItem.update({ where: { id: item.id }, data: { total, reserved } });
  await tx.inventoryReservation.update({ where: { id: reservationId }, data: { status: 'Consumed' } });
  await recordActivity(tx, {
    actorId,
    action: 'inventory.consume',
    entityType: 'InventoryItem',
    entityId: item.id,
    detail: { reservationId, quantity: res.quantity },
  });
  return { applied: true, total, available: item.available, reserved };
}

/** Consume a live reservation (FR-14), running its own row-locked transaction. */
export function consume(reservationId: string, actorId?: string | null): Promise<MutationResult> {
  return prisma.$transaction((tx) => consumeTx(tx, reservationId, actorId));
}

/**
 * Release a live reservation within an existing transaction (FR-14). Moves
 * Reserved → Available. Idempotent by reservation id: releasing an
 * already-released, consumed, or never-existing reservation is a no-op and never
 * drives Reserved below zero.
 */
export async function releaseTx(
  tx: Prisma.TransactionClient,
  reservationId: string,
  actorId?: string | null,
): Promise<MutationResult> {
  const pointer = await tx.inventoryReservation.findUnique({ where: { id: reservationId } });
  if (!pointer) {
    // Never reserved — nothing to release. Report a neutral no-op.
    return { applied: false, total: 0, available: 0, reserved: 0 };
  }

  await lockItem(tx, pointer.inventoryItemId);
  const res = await tx.inventoryReservation.findUnique({ where: { id: reservationId } });
  const item = await tx.inventoryItem.findUnique({ where: { id: pointer.inventoryItemId } });
  if (!res || !item) throw new InventoryError('Inventory item not found.');

  if (res.status !== 'Active') {
    return { applied: false, total: item.total, available: item.available, reserved: item.reserved };
  }

  const available = item.available + res.quantity;
  const reserved = item.reserved - res.quantity;
  assertInvariant(item.total, available, reserved);

  await tx.inventoryItem.update({ where: { id: item.id }, data: { available, reserved } });
  await tx.inventoryReservation.update({ where: { id: reservationId }, data: { status: 'Released' } });
  await recordActivity(tx, {
    actorId,
    action: 'inventory.release',
    entityType: 'InventoryItem',
    entityId: item.id,
    detail: { reservationId, quantity: res.quantity },
  });
  return { applied: true, total: item.total, available, reserved };
}

/** Release a live reservation (FR-14), running its own row-locked transaction. */
export function release(reservationId: string, actorId?: string | null): Promise<MutationResult> {
  return prisma.$transaction((tx) => releaseTx(tx, reservationId, actorId));
}

/**
 * Receive `quantity` into stock within an existing transaction (FR-18). Raises
 * Total and Available together (nothing is reserved) under a row lock on the
 * InventoryItem, re-asserting the AD-3 invariant. Used by purchase posting; the
 * caller (the Purchase row lock + posted flag) guards against a double raise, so
 * this mutator carries no idempotency ledger of its own.
 */
export async function receiveTx(
  tx: Prisma.TransactionClient,
  inventoryItemId: string,
  quantity: number,
  actorId?: string | null,
  detail?: Prisma.InputJsonObject,
): Promise<MutationResult> {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new InventoryError('Received quantity must be a positive whole number.');
  }
  await lockItem(tx, inventoryItemId);
  const item = await tx.inventoryItem.findUnique({ where: { id: inventoryItemId } });
  if (!item) throw new InventoryError('Inventory item not found.');

  const total = item.total + quantity;
  const available = item.available + quantity;
  assertInvariant(total, available, item.reserved);

  await tx.inventoryItem.update({ where: { id: inventoryItemId }, data: { total, available } });
  await recordActivity(tx, {
    actorId,
    action: 'inventory.receive',
    entityType: 'InventoryItem',
    entityId: inventoryItemId,
    detail: { quantity, ...(detail ?? {}) },
  });
  return { applied: true, total, available, reserved: item.reserved };
}

/**
 * Manual stock correction (FR-13, Story 3.5). Sets Total to a physically-counted
 * value and recomputes Available = Total − Reserved in one row-locked
 * transaction; Reserved (outstanding commitments) is left intact. Rejects a
 * `newTotal` below the current Reserved, which would drive Available negative and
 * break the invariant. The change is audit-logged with before/after counters.
 */
export function correctStock(
  equipmentId: string,
  newTotal: number,
  actorId?: string | null,
): Promise<MutationResult> {
  if (!Number.isInteger(newTotal) || newTotal < 0) {
    throw new InventoryError('Corrected total must be a whole number >= 0.');
  }
  return prisma.$transaction(async (tx) => {
    const pointer = await tx.inventoryItem.findUnique({
      where: { equipmentId },
      select: { id: true },
    });
    if (!pointer) throw new InventoryError('Inventory item not found.');

    await lockItem(tx, pointer.id);
    const item = await tx.inventoryItem.findUnique({ where: { id: pointer.id } });
    if (!item) throw new InventoryError('Inventory item not found.');

    if (newTotal < item.reserved) {
      throw new InventoryError(
        `Corrected total (${newTotal}) cannot be below the reserved quantity (${item.reserved}).`,
      );
    }

    const available = newTotal - item.reserved;
    assertInvariant(newTotal, available, item.reserved);

    await tx.inventoryItem.update({
      where: { id: item.id },
      data: { total: newTotal, available },
    });
    await recordActivity(tx, {
      actorId,
      action: 'inventory.correct',
      entityType: 'InventoryItem',
      entityId: item.id,
      detail: {
        from: { total: item.total, available: item.available, reserved: item.reserved },
        to: { total: newTotal, available, reserved: item.reserved },
      },
    });
    return { applied: true, total: newTotal, available, reserved: item.reserved };
  });
}
