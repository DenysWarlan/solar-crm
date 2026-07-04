/**
 * Suppliers domain service (FR-15, AD-2, AD-10). Only this module (and other
 * `src/modules/*`) may touch Prisma directly. Suppliers follow the cross-cutting
 * archive model: a supplier referenced by purchases is archived rather than
 * hard-deleted, and archived suppliers are hidden from the purchase picker.
 * Every write records an ActivityLog row in the same transaction (AD-9).
 */
import { prisma } from '@/lib/db';
import { archiveWhere, decideDelete, type DeleteDecision } from '@/lib/db/archive';
export type { DeleteDecision } from '@/lib/db/archive';
import {
  recordActivity,
  listActivityForEntity,
  type ActivityEntry,
} from '@/modules/activity/activity.service';
import type { Prisma } from '@prisma/client';

export function getSupplier(id: string) {
  return prisma.supplier.findUnique({ where: { id } });
}

/** Reverse-chronological activity for a supplier's detail Activity tab. */
export function getSupplierActivity(id: string): Promise<ActivityEntry[]> {
  return listActivityForEntity(prisma, 'Supplier', id);
}

export interface SupplierPurchaseSummary {
  id: string;
  purchaseDate: Date;
  status: 'Draft' | 'Posted';
  itemCount: number;
  total: string;
}

export interface SupplierDetail {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  contactName: string | null;
  notes: string | null;
  archivedAt: Date | null;
  createdAt: Date;
  purchases: SupplierPurchaseSummary[];
}

/**
 * Supplier with its purchase history (FR-15). Each purchase is summarized with
 * its line count and a computed total (Σ qty × unit-price snapshot, AD-8), most
 * recent first.
 */
export async function getSupplierDetail(id: string): Promise<SupplierDetail | null> {
  const supplier = await prisma.supplier.findUnique({
    where: { id },
    include: {
      purchases: {
        orderBy: { purchaseDate: 'desc' },
        include: { items: { select: { quantity: true, unitPriceSnapshot: true } } },
      },
    },
  });
  if (!supplier) return null;

  return {
    id: supplier.id,
    name: supplier.name,
    email: supplier.email,
    phone: supplier.phone,
    contactName: supplier.contactName,
    notes: supplier.notes,
    archivedAt: supplier.archivedAt,
    createdAt: supplier.createdAt,
    purchases: supplier.purchases.map((p) => {
      const total = p.items.reduce(
        (sum, it) => sum + it.quantity * Number(it.unitPriceSnapshot),
        0,
      );
      return {
        id: p.id,
        purchaseDate: p.purchaseDate,
        status: p.status as 'Draft' | 'Posted',
        itemCount: p.items.length,
        total: total.toFixed(2),
      };
    }),
  };
}

export const SUPPLIER_SORT_COLUMNS = ['name', 'email', 'createdAt'] as const;
export type SupplierSortColumn = (typeof SUPPLIER_SORT_COLUMNS)[number];
export type SortDirection = 'asc' | 'desc';

export const DEFAULT_SUPPLIER_PAGE_SIZE = 20;

export interface SupplierListQuery {
  q?: string;
  sort?: string;
  dir?: string;
  page?: number;
  pageSize?: number;
  includeArchived?: boolean;
}

export interface SupplierListResult {
  rows: Array<{
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    contactName: string | null;
    archivedAt: Date | null;
    createdAt: Date;
  }>;
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  sort: SupplierSortColumn;
  dir: SortDirection;
}

function normalizeSort(sort?: string): SupplierSortColumn {
  return SUPPLIER_SORT_COLUMNS.includes(sort as SupplierSortColumn)
    ? (sort as SupplierSortColumn)
    : 'name';
}

function normalizeDir(dir?: string): SortDirection {
  return dir === 'desc' ? 'desc' : 'asc';
}

/**
 * Server-side paginated supplier list (FR-15, NFR-1). Search matches
 * name/email/phone/contact case-insensitively; sort keys are allow-listed;
 * the page is clamped to range. Archived suppliers are excluded unless opted in.
 */
export async function listSuppliersPage(
  query: SupplierListQuery = {},
): Promise<SupplierListResult> {
  const sort = normalizeSort(query.sort);
  const dir = normalizeDir(query.dir);
  const pageSize =
    query.pageSize && query.pageSize > 0 && query.pageSize <= 100
      ? Math.floor(query.pageSize)
      : DEFAULT_SUPPLIER_PAGE_SIZE;

  const term = query.q?.trim();
  const search: Prisma.SupplierWhereInput = term
    ? {
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { email: { contains: term, mode: 'insensitive' } },
          { phone: { contains: term, mode: 'insensitive' } },
          { contactName: { contains: term, mode: 'insensitive' } },
        ],
      }
    : {};

  const where: Prisma.SupplierWhereInput = {
    ...archiveWhere(query.includeArchived),
    ...search,
  };

  const total = await prisma.supplier.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Math.floor(query.page ?? 1)), pageCount);

  const rows = await prisma.supplier.findMany({
    where,
    orderBy: { [sort]: dir },
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      contactName: true,
      archivedAt: true,
      createdAt: true,
    },
  });

  return { rows, total, page, pageSize, pageCount, sort, dir };
}

export interface SupplierPickerOption {
  id: string;
  name: string;
}

/** Active suppliers for the purchase supplier picker (FR-15) — archived excluded. */
export function listSuppliersForPicker(): Promise<SupplierPickerOption[]> {
  return prisma.supplier.findMany({
    where: { archivedAt: null },
    orderBy: { name: 'asc' },
    select: { id: true, name: true },
  });
}

export interface SupplierWriteInput {
  name: string;
  email?: string;
  phone?: string;
  contactName?: string;
  notes?: string;
}

function supplierData(input: SupplierWriteInput) {
  return {
    name: input.name,
    email: input.email ?? null,
    phone: input.phone ?? null,
    contactName: input.contactName ?? null,
    notes: input.notes ?? null,
  };
}

/** Create a supplier (FR-15, AD-6). Records an activity row in the same txn. */
export function createSupplier(input: SupplierWriteInput, actorId?: string | null) {
  return prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.create({ data: supplierData(input) });
    await recordActivity(tx, {
      actorId,
      action: 'supplier.create',
      entityType: 'Supplier',
      entityId: supplier.id,
    });
    return supplier;
  });
}

/** Update a supplier (FR-15). Logs the edit in the same transaction (AD-9). */
export function updateSupplier(
  id: string,
  input: SupplierWriteInput,
  actorId?: string | null,
) {
  return prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.update({
      where: { id },
      data: supplierData(input),
    });
    await recordActivity(tx, {
      actorId,
      action: 'supplier.update',
      entityType: 'Supplier',
      entityId: id,
    });
    return supplier;
  });
}

/** Set archivedAt (reversible). Hides the supplier from lists and the picker. */
export function archiveSupplier(id: string, actorId?: string | null) {
  return prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.update({
      where: { id },
      data: { archivedAt: new Date() },
    });
    await recordActivity(tx, {
      actorId,
      action: 'supplier.archive',
      entityType: 'Supplier',
      entityId: id,
    });
    return supplier;
  });
}

/** Clear archivedAt — returns the supplier to default lists and the picker. */
export function unarchiveSupplier(id: string, actorId?: string | null) {
  return prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.update({
      where: { id },
      data: { archivedAt: null },
    });
    await recordActivity(tx, {
      actorId,
      action: 'supplier.unarchive',
      entityType: 'Supplier',
      entityId: id,
    });
    return supplier;
  });
}

/** Count purchases referencing the supplier — these block a hard delete (AD-10). */
async function countSupplierReferences(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<Record<string, number>> {
  const purchases = await tx.purchase.count({ where: { supplierId: id } });
  return purchases > 0 ? { purchases } : {};
}

/**
 * Delete when unreferenced, otherwise archive (AD-10, FR-15). A supplier with
 * purchase history is archived; the `onDelete: Restrict` FK on Purchase enforces
 * the same rule at the DB even if this service is bypassed.
 */
export function deleteOrArchiveSupplier(
  id: string,
  actorId?: string | null,
): Promise<DeleteDecision> {
  return prisma.$transaction(async (tx) => {
    const decision = decideDelete(await countSupplierReferences(tx, id));

    if (decision.action === 'delete') {
      await tx.supplier.delete({ where: { id } });
      await recordActivity(tx, {
        actorId,
        action: 'supplier.delete',
        entityType: 'Supplier',
        entityId: id,
      });
    } else {
      await tx.supplier.update({ where: { id }, data: { archivedAt: new Date() } });
      await recordActivity(tx, {
        actorId,
        action: 'supplier.archive',
        entityType: 'Supplier',
        entityId: id,
        detail: { reason: 'referenced', blockingRefs: decision.blockingRefs },
      });
    }

    return decision;
  });
}
