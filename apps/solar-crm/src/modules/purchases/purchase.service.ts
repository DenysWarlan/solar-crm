/**
 * Purchases domain service (FR-16, FR-17, FR-18, AD-2, AD-8). Only this module
 * (and other `src/modules/*`) may touch Prisma directly. A purchase is created
 * in an unposted (Draft) state with snapshot-priced items; posting raises stock
 * via the InventoryService in one row-locked, idempotent transaction (FR-18).
 * Every write records an ActivityLog row in the same transaction (AD-9).
 */
import { prisma } from '@/lib/db';
import { archiveWhere } from '@/lib/db/archive';
import { recordActivity } from '@/modules/activity/activity.service';
import { receiveTx } from '@/modules/inventory/inventory.service';
import { categoryLabel, type EquipmentCategoryValue } from '@/lib/schemas';

/** Raised when a purchase cannot be created/edited; carries a user-facing message. */
export class PurchaseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PurchaseError';
  }
}

export interface PurchaseEquipmentOption {
  id: string;
  manufacturer: string;
  model: string;
  category: EquipmentCategoryValue;
  categoryLabel: string;
  /** Current catalog price, suggested as the default unit price (2 decimals). */
  price: string;
}

/**
 * Active (non-archived) catalog models for the purchase item picker (FR-16,
 * AD-10). Archived models are excluded — they can't be added to a new purchase.
 */
export async function listEquipmentForPurchase(): Promise<PurchaseEquipmentOption[]> {
  const records = await prisma.equipment.findMany({
    where: archiveWhere(false),
    orderBy: [{ manufacturer: 'asc' }, { model: 'asc' }],
    select: { id: true, manufacturer: true, model: true, category: true, price: true },
  });
  return records.map((e) => ({
    id: e.id,
    manufacturer: e.manufacturer,
    model: e.model,
    category: e.category as EquipmentCategoryValue,
    categoryLabel: categoryLabel(e.category),
    price: e.price.toFixed(2),
  }));
}

export interface PurchaseItemWriteInput {
  equipmentId: string;
  quantity: number;
  /** Unit price as a string; snapshotted onto the item (AD-8). */
  unitPrice: string;
}

export interface PurchaseWriteInput {
  supplierId: string;
  /** ISO date (YYYY-MM-DD). */
  purchaseDate: string;
  items: PurchaseItemWriteInput[];
}

/**
 * Create a Draft purchase with snapshot-priced items (FR-16, AD-8). Re-validates
 * server-side: supplier exists and is active (no purchases to archived suppliers,
 * FR-15), date is not in the future, at least one item, and every referenced
 * equipment model exists and is active. The unit price is snapshotted per line.
 */
export function createPurchase(input: PurchaseWriteInput, actorId?: string | null) {
  if (input.items.length === 0) {
    throw new PurchaseError('A purchase requires at least one item.');
  }

  const today = new Date().toISOString().slice(0, 10);
  if (input.purchaseDate > today) {
    throw new PurchaseError('Purchase date cannot be in the future.');
  }

  return prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.findUnique({
      where: { id: input.supplierId },
      select: { id: true, archivedAt: true },
    });
    if (!supplier) throw new PurchaseError('Supplier not found.');
    if (supplier.archivedAt) {
      throw new PurchaseError('Cannot record a purchase for an archived supplier.');
    }

    // Validate every referenced equipment exists and is active in one query.
    const equipmentIds = [...new Set(input.items.map((it) => it.equipmentId))];
    const equipment = await tx.equipment.findMany({
      where: { id: { in: equipmentIds } },
      select: { id: true, archivedAt: true },
    });
    const byId = new Map(equipment.map((e) => [e.id, e]));
    for (const it of input.items) {
      const e = byId.get(it.equipmentId);
      if (!e) throw new PurchaseError('An item references an unknown equipment model.');
      if (e.archivedAt) {
        throw new PurchaseError('An item references an archived equipment model.');
      }
      if (!Number.isInteger(it.quantity) || it.quantity <= 0) {
        throw new PurchaseError('Each item quantity must be a whole number greater than 0.');
      }
      if (Number(it.unitPrice) < 0) {
        throw new PurchaseError('Each item unit price must be zero or greater.');
      }
    }

    const purchase = await tx.purchase.create({
      data: {
        supplierId: input.supplierId,
        purchaseDate: new Date(input.purchaseDate + 'T00:00:00.000Z'),
        status: 'Draft',
        items: {
          create: input.items.map((it) => ({
            equipmentId: it.equipmentId,
            quantity: it.quantity,
            unitPriceSnapshot: it.unitPrice,
          })),
        },
      },
    });

    await recordActivity(tx, {
      actorId,
      action: 'purchase.create',
      entityType: 'Purchase',
      entityId: purchase.id,
      detail: { supplierId: input.supplierId, itemCount: input.items.length },
    });

    return purchase;
  });
}

export interface PostPurchaseResult {
  id: string;
  status: 'Draft' | 'Posted';
  /** True when this call performed the inventory raise; false on an idempotent repeat. */
  applied: boolean;
  postedAt: Date | null;
}

/**
 * Post a Draft purchase into inventory (FR-18, AD-3, NFR-2/6). In one transaction:
 * take a `FOR UPDATE` row lock on the Purchase, re-read its status under the lock,
 * and — only if still Draft — raise Total and Available by each item's quantity via
 * the InventoryService (its own per-item row lock + invariant re-assertion), then
 * flip the purchase to Posted with a postedAt stamp. A double-submit or retry finds
 * the row already Posted under the lock and returns a no-op, so inventory is never
 * raised twice. Posting an already-posted purchase is idempotent, not an error.
 */
export function postPurchase(id: string, actorId?: string | null): Promise<PostPurchaseResult> {
  return prisma.$transaction(async (tx) => {
    // Row lock on the posted flag: serializes concurrent posts of the same purchase.
    await tx.$queryRaw`SELECT id FROM "Purchase" WHERE id = ${id} FOR UPDATE`;

    const purchase = await tx.purchase.findUnique({
      where: { id },
      include: { items: { select: { equipmentId: true, quantity: true } } },
    });
    if (!purchase) throw new PurchaseError('Purchase not found.');

    // Idempotent no-op: already posted, do not raise inventory a second time.
    if (purchase.status === 'Posted') {
      return { id: purchase.id, status: 'Posted', applied: false, postedAt: purchase.postedAt };
    }

    // Resolve each line's InventoryItem (1:1 with Equipment, created at zero on
    // catalog entry) and raise stock. Archived equipment still receives stock —
    // the goods physically arrived; the InventoryItem is never removed on archive.
    const equipmentIds = [...new Set(purchase.items.map((it) => it.equipmentId))];
    const inventoryItems = await tx.inventoryItem.findMany({
      where: { equipmentId: { in: equipmentIds } },
      select: { id: true, equipmentId: true },
    });
    const invByEquipmentId = new Map(inventoryItems.map((iv) => [iv.equipmentId, iv.id]));

    for (const item of purchase.items) {
      const inventoryItemId = invByEquipmentId.get(item.equipmentId);
      if (!inventoryItemId) {
        throw new PurchaseError('An item references equipment with no inventory record.');
      }
      await receiveTx(tx, inventoryItemId, item.quantity, actorId, { purchaseId: id });
    }

    const postedAt = new Date();
    await tx.purchase.update({ where: { id }, data: { status: 'Posted', postedAt } });
    await recordActivity(tx, {
      actorId,
      action: 'purchase.post',
      entityType: 'Purchase',
      entityId: id,
      detail: { itemCount: purchase.items.length },
    });

    return { id, status: 'Posted', applied: true, postedAt };
  });
}

export interface PurchaseListRow {
  id: string;
  supplierId: string;
  supplierName: string;
  purchaseDate: Date;
  status: 'Draft' | 'Posted';
  itemCount: number;
  total: string;
}

/** All purchases, most recent first, with supplier name and computed total (FR-17). */
export async function listPurchases(): Promise<PurchaseListRow[]> {
  const rows = await prisma.purchase.findMany({
    orderBy: [{ purchaseDate: 'desc' }, { createdAt: 'desc' }],
    include: {
      supplier: { select: { name: true } },
      items: { select: { quantity: true, unitPriceSnapshot: true } },
    },
  });
  return rows.map((p) => {
    const total = p.items.reduce((sum, it) => sum + it.quantity * Number(it.unitPriceSnapshot), 0);
    return {
      id: p.id,
      supplierId: p.supplierId,
      supplierName: p.supplier.name,
      purchaseDate: p.purchaseDate,
      status: p.status as 'Draft' | 'Posted',
      itemCount: p.items.length,
      total: total.toFixed(2),
    };
  });
}

export interface PurchaseDetailItem {
  id: string;
  equipmentId: string;
  manufacturer: string;
  model: string;
  categoryLabel: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
}

export interface PurchaseDetail {
  id: string;
  supplierId: string;
  supplierName: string;
  supplierArchivedAt: Date | null;
  purchaseDate: Date;
  status: 'Draft' | 'Posted';
  postedAt: Date | null;
  createdAt: Date;
  items: PurchaseDetailItem[];
  total: string;
}

/** A purchase with its items, supplier, and totals (FR-17). */
export async function getPurchaseDetail(id: string): Promise<PurchaseDetail | null> {
  const p = await prisma.purchase.findUnique({
    where: { id },
    include: {
      supplier: { select: { name: true, archivedAt: true } },
      items: {
        orderBy: { createdAt: 'asc' },
        include: { equipment: { select: { manufacturer: true, model: true, category: true } } },
      },
    },
  });
  if (!p) return null;

  let total = 0;
  const items: PurchaseDetailItem[] = p.items.map((it) => {
    const unit = Number(it.unitPriceSnapshot);
    const lineTotal = it.quantity * unit;
    total += lineTotal;
    return {
      id: it.id,
      equipmentId: it.equipmentId,
      manufacturer: it.equipment.manufacturer,
      model: it.equipment.model,
      categoryLabel: categoryLabel(it.equipment.category),
      quantity: it.quantity,
      unitPrice: unit.toFixed(2),
      lineTotal: lineTotal.toFixed(2),
    };
  });

  return {
    id: p.id,
    supplierId: p.supplierId,
    supplierName: p.supplier.name,
    supplierArchivedAt: p.supplier.archivedAt,
    purchaseDate: p.purchaseDate,
    status: p.status as 'Draft' | 'Posted',
    postedAt: p.postedAt,
    createdAt: p.createdAt,
    items,
    total: total.toFixed(2),
  };
}
