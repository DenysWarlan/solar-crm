/**
 * Equipment domain service (FR-11, FR-12). The catalog read side lives here;
 * create/edit/archive (Story 3.2) extend this file. Only `src/modules/*` may
 * touch Prisma (AD-2); the UI/Server-Action layer calls these functions.
 *
 * An Equipment model owns a 1:1 InventoryItem (created with it in Story 3.2).
 * Archive-over-delete (AD-10) hides a referenced model from lists/pickers while
 * retaining it for history.
 */
import { prisma } from '@/lib/db';
import { archiveWhere, decideDelete, type DeleteDecision } from '@/lib/db/archive';
import {
  EQUIPMENT_CATEGORIES,
  isEquipmentCategory,
  categoryLabel,
  normalizeSpecs,
  type EquipmentCategoryValue,
} from '@/lib/schemas';
import {
  recordActivity,
  listActivityForEntity,
  type ActivityEntry,
} from '@/modules/activity/activity.service';
import { Prisma, type EquipmentCategory } from '@prisma/client';

// Re-export the prisma-free category primitives so the UI/table can import them
// from the domain service (AD-2) while their canonical home stays in lib/schemas.
export { EQUIPMENT_CATEGORIES, isEquipmentCategory, categoryLabel };
export type { EquipmentCategoryValue } from '@/lib/schemas';
export type { DeleteDecision } from '@/lib/db/archive';

export const DEFAULT_EQUIPMENT_PAGE_SIZE = 20;

export interface EquipmentListRow {
  id: string;
  manufacturer: string;
  model: string;
  category: EquipmentCategoryValue;
  /** Snapshot-source list price, formatted to 2 decimals. */
  price: string;
  /** Live available stock from the 1:1 inventory item (0 when none yet). */
  available: number;
  archivedAt: Date | null;
}

export interface EquipmentListQuery {
  category?: string;
  page?: number;
  pageSize?: number;
  includeArchived?: boolean;
}

export interface EquipmentListResult {
  rows: EquipmentListRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  category: EquipmentCategoryValue | null;
  includeArchived: boolean;
}

/**
 * Server-paginated catalog (FR-11, UX-DR3). Filters by category (an unknown
 * value is ignored, not injected) and hides archived models unless opted in
 * (AD-10). Each row carries the live Available quantity from the 1:1 inventory
 * item. Page is clamped to the valid range rather than erroring.
 */
export async function listEquipmentPage(
  query: EquipmentListQuery = {},
): Promise<EquipmentListResult> {
  const pageSize =
    query.pageSize && query.pageSize > 0 && query.pageSize <= 100
      ? Math.floor(query.pageSize)
      : DEFAULT_EQUIPMENT_PAGE_SIZE;

  const category = isEquipmentCategory(query.category) ? query.category : null;
  const includeArchived = Boolean(query.includeArchived);

  const where: Prisma.EquipmentWhereInput = {
    ...archiveWhere(includeArchived),
    ...(category ? { category: category as EquipmentCategory } : {}),
  };

  const total = await prisma.equipment.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Math.floor(query.page ?? 1)), pageCount);

  const records = await prisma.equipment.findMany({
    where,
    orderBy: [{ category: 'asc' }, { manufacturer: 'asc' }, { model: 'asc' }],
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      manufacturer: true,
      model: true,
      category: true,
      price: true,
      archivedAt: true,
      inventoryItem: { select: { available: true } },
    },
  });

  const rows: EquipmentListRow[] = records.map((e) => ({
    id: e.id,
    manufacturer: e.manufacturer,
    model: e.model,
    category: e.category as EquipmentCategoryValue,
    price: e.price.toFixed(2),
    available: e.inventoryItem?.available ?? 0,
    archivedAt: e.archivedAt,
  }));

  return { rows, total, page, pageSize, pageCount, category, includeArchived };
}

export interface EquipmentDetail {
  id: string;
  manufacturer: string;
  model: string;
  category: EquipmentCategoryValue;
  specs: Record<string, unknown>;
  warrantyMonths: number | null;
  price: string;
  /** Supplier (purchase) price — null when not recorded. */
  supplierPrice: string | null;
  /** price − supplierPrice, or null when no supplier price is recorded. */
  margin: string | null;
  archivedAt: Date | null;
  inventory: { total: number; available: number; reserved: number; lowStockThreshold: number | null } | null;
}

/** Full equipment model with its 1:1 inventory item, for the detail page. */
export async function getEquipmentDetail(id: string): Promise<EquipmentDetail | null> {
  const e = await prisma.equipment.findUnique({
    where: { id },
    include: { inventoryItem: true },
  });
  if (!e) return null;
  return {
    id: e.id,
    manufacturer: e.manufacturer,
    model: e.model,
    category: e.category as EquipmentCategoryValue,
    specs: (e.specs ?? {}) as Record<string, unknown>,
    warrantyMonths: e.warrantyMonths,
    price: e.price.toFixed(2),
    supplierPrice: e.supplierPrice ? e.supplierPrice.toFixed(2) : null,
    margin: e.supplierPrice ? e.price.sub(e.supplierPrice).toFixed(2) : null,
    archivedAt: e.archivedAt,
    inventory: e.inventoryItem
      ? {
          total: e.inventoryItem.total,
          available: e.inventoryItem.available,
          reserved: e.inventoryItem.reserved,
          lowStockThreshold: e.inventoryItem.lowStockThreshold,
        }
      : null,
  };
}

export class EquipmentValidationError extends Error {
  constructor(
    message: string,
    readonly fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = 'EquipmentValidationError';
  }
}

export interface EquipmentWriteInput {
  manufacturer: string;
  model: string;
  category: EquipmentCategoryValue;
  warrantyMonths: number | null;
  price: string;
  supplierPrice: string | null;
  specs: Record<string, unknown>;
}

/**
 * Count the references that lock an equipment model's category and force
 * archive-over-delete (FR-12, AD-10). A model is "referenced" once it carries
 * non-zero stock; Story 2.3 (assigned equipment) and Epic 4 (purchase items)
 * extend this map with their own counts, and their `onDelete: Restrict` FKs
 * back the same rule at the database. The 1:1 InventoryItem itself is an owned
 * child (cascade), not a reference.
 */
async function countEquipmentReferences(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<Record<string, number>> {
  const [item, projectLines] = await Promise.all([
    tx.inventoryItem.findUnique({
      where: { equipmentId: id },
      select: { total: true, reserved: true },
    }),
    tx.projectEquipment.count({ where: { equipmentId: id } }),
  ]);
  const refs: Record<string, number> = {};
  const stock = (item?.total ?? 0) + (item?.reserved ?? 0);
  if (stock > 0) refs.stock = stock;
  if (projectLines > 0) refs.projectLines = projectLines;
  return refs;
}

/**
 * Create an Equipment model and its 1:1 InventoryItem at zero in one
 * transaction (FR-12, AD-8). Specs are re-normalized against the category
 * schema before persistence. The activity log records the creation (AD-9).
 */
export function createEquipment(input: EquipmentWriteInput, actorId?: string | null) {
  return prisma.$transaction(async (tx) => {
    const equipment = await tx.equipment.create({
      data: {
        manufacturer: input.manufacturer,
        model: input.model,
        category: input.category as EquipmentCategory,
        specs: normalizeSpecs(input.category, input.specs) as Prisma.InputJsonValue,
        warrantyMonths: input.warrantyMonths,
        price: new Prisma.Decimal(input.price),
        supplierPrice: input.supplierPrice ? new Prisma.Decimal(input.supplierPrice) : null,
        inventoryItem: { create: { total: 0, available: 0, reserved: 0 } },
      },
    });
    await recordActivity(tx, {
      actorId,
      action: 'equipment.create',
      entityType: 'Equipment',
      entityId: equipment.id,
    });
    return equipment;
  });
}

/**
 * Update an Equipment model (FR-12). The category is immutable once the model
 * is referenced (see `countEquipmentReferences`); attempting to change it then
 * is rejected. Price/spec edits apply to future snapshots only — existing
 * project/purchase totals hold their own snapshots and are untouched (AD-8).
 */
export function updateEquipment(
  id: string,
  input: EquipmentWriteInput,
  actorId?: string | null,
) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.equipment.findUnique({
      where: { id },
      select: { category: true },
    });
    if (!current) throw new EquipmentValidationError('Equipment not found.');

    if (current.category !== input.category) {
      const refs = await countEquipmentReferences(tx, id);
      if (Object.keys(refs).length > 0) {
        throw new EquipmentValidationError(
          'Category cannot be changed once the model is in use.',
          { category: 'Category is locked because this model has stock or references.' },
        );
      }
    }

    const equipment = await tx.equipment.update({
      where: { id },
      data: {
        manufacturer: input.manufacturer,
        model: input.model,
        category: input.category as EquipmentCategory,
        specs: normalizeSpecs(input.category, input.specs) as Prisma.InputJsonValue,
        warrantyMonths: input.warrantyMonths,
        price: new Prisma.Decimal(input.price),
        supplierPrice: input.supplierPrice ? new Prisma.Decimal(input.supplierPrice) : null,
      },
    });
    await recordActivity(tx, {
      actorId,
      action: 'equipment.update',
      entityType: 'Equipment',
      entityId: id,
    });
    return equipment;
  });
}

/** Set archivedAt — hides the model from catalog default/pickers (AD-10). */
export function archiveEquipment(id: string, actorId?: string | null) {
  return prisma.$transaction(async (tx) => {
    const equipment = await tx.equipment.update({
      where: { id },
      data: { archivedAt: new Date() },
    });
    await recordActivity(tx, {
      actorId,
      action: 'equipment.archive',
      entityType: 'Equipment',
      entityId: id,
    });
    return equipment;
  });
}

/** Clear archivedAt — returns the model to catalog default lists (AD-10). */
export function unarchiveEquipment(id: string, actorId?: string | null) {
  return prisma.$transaction(async (tx) => {
    const equipment = await tx.equipment.update({
      where: { id },
      data: { archivedAt: null },
    });
    await recordActivity(tx, {
      actorId,
      action: 'equipment.unarchive',
      entityType: 'Equipment',
      entityId: id,
    });
    return equipment;
  });
}

/**
 * Delete when unreferenced (no stock/references), otherwise archive (AD-10,
 * FR-28). Deleting cascades the owned 1:1 InventoryItem. Returns the decision so
 * the caller can message the user.
 */
export function deleteOrArchiveEquipment(
  id: string,
  actorId?: string | null,
): Promise<DeleteDecision> {
  return prisma.$transaction(async (tx) => {
    const decision = decideDelete(await countEquipmentReferences(tx, id));

    if (decision.action === 'delete') {
      await tx.equipment.delete({ where: { id } });
      await recordActivity(tx, {
        actorId,
        action: 'equipment.delete',
        entityType: 'Equipment',
        entityId: id,
      });
    } else {
      await tx.equipment.update({ where: { id }, data: { archivedAt: new Date() } });
      await recordActivity(tx, {
        actorId,
        action: 'equipment.archive',
        entityType: 'Equipment',
        entityId: id,
        detail: { reason: 'referenced', blockingRefs: decision.blockingRefs },
      });
    }
    return decision;
  });
}

/** Reverse-chronological activity for an equipment model's detail (FR-6). */
export function getEquipmentActivity(id: string): Promise<ActivityEntry[]> {
  return listActivityForEntity(prisma, 'Equipment', id);
}
