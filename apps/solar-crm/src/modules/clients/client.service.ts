/**
 * Clients domain service — the first adopter of the cross-cutting archive model
 * (AD-10, FR-28). The UI/Server-Action layer calls these functions; only this
 * module (and other `src/modules/*`) may touch Prisma directly (AD-2).
 *
 * List/create UI and full address + Zod validation arrive in Stories 1.7/1.8;
 * this story establishes archive, unarchive, and the delete-vs-archive guard.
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

export interface ListClientsOptions {
  /** When true, archived clients are included (the "Include archived" toggle). */
  includeArchived?: boolean;
}

/** Default list: archived clients excluded unless opted in (AD-10). */
export function listClients({ includeArchived = false }: ListClientsOptions = {}) {
  return prisma.client.findMany({
    where: archiveWhere(includeArchived),
    orderBy: { name: 'asc' },
  });
}

export function getClient(id: string) {
  return prisma.client.findUnique({ where: { id } });
}

/** Client with its installation addresses, for the edit form and detail (1.9). */
export function getClientDetail(id: string) {
  return prisma.client.findUnique({
    where: { id },
    include: { addresses: { orderBy: { createdAt: 'asc' } } },
  });
}

/** Reverse-chronological activity for a client's detail Activity tab (FR-6). */
export function getClientActivity(id: string): Promise<ActivityEntry[]> {
  return listActivityForEntity(prisma, 'Client', id);
}

/** Columns a caller may sort by. Anything else is rejected (no column injection). */
export const CLIENT_SORT_COLUMNS = ['name', 'email', 'createdAt'] as const;
export type ClientSortColumn = (typeof CLIENT_SORT_COLUMNS)[number];
export type SortDirection = 'asc' | 'desc';

export const DEFAULT_CLIENT_PAGE_SIZE = 20;

export interface ClientListQuery {
  /** Free-text search over name/email/phone; blank/whitespace = no filter. */
  q?: string;
  sort?: string;
  dir?: string;
  page?: number;
  pageSize?: number;
  includeArchived?: boolean;
}

export interface ClientListResult {
  rows: Array<{
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    archivedAt: Date | null;
    createdAt: Date;
  }>;
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  sort: ClientSortColumn;
  dir: SortDirection;
}

/** Coerce an untrusted sort key to an allow-listed column (default `name`). */
function normalizeSort(sort?: string): ClientSortColumn {
  return CLIENT_SORT_COLUMNS.includes(sort as ClientSortColumn)
    ? (sort as ClientSortColumn)
    : 'name';
}

function normalizeDir(dir?: string): SortDirection {
  return dir === 'desc' ? 'desc' : 'asc';
}

/**
 * Server-side paginated client list (FR-4, NFR-1). Search matches name/email/
 * phone case-insensitively; a blank query is treated as no filter. Sort keys are
 * allow-listed — an unknown key falls back to `name` rather than injecting a raw
 * column. The requested page is clamped to the valid range instead of erroring.
 * Archived clients are excluded unless `includeArchived` (AD-10).
 */
export async function listClientsPage(query: ClientListQuery = {}): Promise<ClientListResult> {
  const sort = normalizeSort(query.sort);
  const dir = normalizeDir(query.dir);
  const pageSize =
    query.pageSize && query.pageSize > 0 && query.pageSize <= 100
      ? Math.floor(query.pageSize)
      : DEFAULT_CLIENT_PAGE_SIZE;

  const term = query.q?.trim();
  const search: Prisma.ClientWhereInput = term
    ? {
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { email: { contains: term, mode: 'insensitive' } },
          { phone: { contains: term, mode: 'insensitive' } },
        ],
      }
    : {};

  const where: Prisma.ClientWhereInput = {
    ...archiveWhere(query.includeArchived),
    ...search,
  };

  const total = await prisma.client.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Math.floor(query.page ?? 1)), pageCount);

  const rows = await prisma.client.findMany({
    where,
    orderBy: { [sort]: dir },
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      archivedAt: true,
      createdAt: true,
    },
  });

  return { rows, total, page, pageSize, pageCount, sort, dir };
}

export interface AddressWriteInput {
  id?: string;
  label?: string;
  line1: string;
  line2?: string;
  city: string;
  region?: string;
  postalCode?: string;
  country?: string;
}

export interface ClientWriteInput {
  name: string;
  email?: string;
  phone?: string;
  addresses: AddressWriteInput[];
}

function addressData(a: AddressWriteInput) {
  return {
    label: a.label ?? null,
    line1: a.line1,
    line2: a.line2 ?? null,
    city: a.city,
    region: a.region ?? null,
    postalCode: a.postalCode ?? null,
    country: a.country ?? null,
  };
}

export interface DuplicateMatch {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
}

/**
 * Potential duplicates (FR-5): active clients sharing the same email or phone.
 * Non-blocking — the caller warns and lets the user proceed. `excludeId` skips
 * the record being edited.
 */
export async function findDuplicateClients(
  input: { email?: string; phone?: string },
  excludeId?: string,
): Promise<DuplicateMatch[]> {
  const or: Prisma.ClientWhereInput[] = [];
  if (input.email) or.push({ email: { equals: input.email, mode: 'insensitive' } });
  if (input.phone) or.push({ phone: input.phone });
  if (or.length === 0) return [];

  return prisma.client.findMany({
    where: {
      archivedAt: null,
      ...(excludeId ? { id: { not: excludeId } } : {}),
      OR: or,
    },
    select: { id: true, name: true, email: true, phone: true },
    take: 5,
  });
}

/** Create a client with its addresses (FR-5, AD-6). At least one address required. */
export function createClient(input: ClientWriteInput, actorId?: string | null) {
  if (input.addresses.length === 0) {
    throw new Error('A client requires at least one installation address');
  }
  return prisma.$transaction(async (tx) => {
    const client = await tx.client.create({
      data: {
        name: input.name,
        email: input.email ?? null,
        phone: input.phone ?? null,
        addresses: { create: input.addresses.map(addressData) },
      },
    });
    await recordActivity(tx, {
      actorId,
      action: 'client.create',
      entityType: 'Client',
      entityId: client.id,
    });
    return client;
  });
}

/**
 * Update a client and reconcile its addresses (FR-5). Addresses with an `id`
 * are updated, new ones created, and any not present are removed — but the
 * min-one rule is enforced first so the last address can never be deleted. The
 * edit records an ActivityLog entry in the same transaction (AD-9).
 */
export function updateClient(id: string, input: ClientWriteInput, actorId?: string | null) {
  if (input.addresses.length === 0) {
    throw new Error('A client requires at least one installation address');
  }
  return prisma.$transaction(async (tx) => {
    await tx.client.update({
      where: { id },
      data: {
        name: input.name,
        email: input.email ?? null,
        phone: input.phone ?? null,
      },
    });

    const keepIds = input.addresses.filter((a) => a.id).map((a) => a.id as string);
    await tx.installationAddress.deleteMany({
      where: { clientId: id, id: { notIn: keepIds.length ? keepIds : ['__none__'] } },
    });
    for (const a of input.addresses) {
      if (a.id) {
        await tx.installationAddress.update({ where: { id: a.id }, data: addressData(a) });
      } else {
        await tx.installationAddress.create({ data: { clientId: id, ...addressData(a) } });
      }
    }

    await recordActivity(tx, {
      actorId,
      action: 'client.update',
      entityType: 'Client',
      entityId: id,
    });
    return tx.client.findUnique({ where: { id }, include: { addresses: true } });
  });
}

/** Set archivedAt (reversible). No-op-safe: re-archiving keeps the row hidden. */
export function archiveClient(id: string, actorId?: string | null) {
  return prisma.$transaction(async (tx) => {
    const client = await tx.client.update({
      where: { id },
      data: { archivedAt: new Date() },
    });
    await recordActivity(tx, {
      actorId,
      action: 'client.archive',
      entityType: 'Client',
      entityId: id,
    });
    return client;
  });
}

/** Clear archivedAt — returns the client to default lists and pickers (AD-10). */
export function unarchiveClient(id: string, actorId?: string | null) {
  return prisma.$transaction(async (tx) => {
    const client = await tx.client.update({
      where: { id },
      data: { archivedAt: null },
    });
    await recordActivity(tx, {
      actorId,
      action: 'client.unarchive',
      entityType: 'Client',
      entityId: id,
    });
    return client;
  });
}

/**
 * Count the references that block a hard delete. Owned children (installation
 * addresses, Story 1.8) cascade and are NOT references. Projects (Epic 2) are
 * external references — their `onDelete: Restrict` FKs enforce the same rule at
 * the DB even if a caller bypasses this service.
 */
async function countClientReferences(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<Record<string, number>> {
  const projects = await tx.project.count({ where: { clientId: id } });
  return projects > 0 ? { projects } : {};
}

/**
 * Delete when unreferenced, otherwise archive (AD-10). Returns the decision so
 * the caller can message the user ("archived because it is referenced by …").
 */
export function deleteOrArchiveClient(
  id: string,
  actorId?: string | null,
): Promise<DeleteDecision> {
  return prisma.$transaction(async (tx) => {
    const decision = decideDelete(await countClientReferences(tx, id));

    if (decision.action === 'delete') {
      await tx.client.delete({ where: { id } });
      await recordActivity(tx, {
        actorId,
        action: 'client.delete',
        entityType: 'Client',
        entityId: id,
      });
    } else {
      await tx.client.update({ where: { id }, data: { archivedAt: new Date() } });
      await recordActivity(tx, {
        actorId,
        action: 'client.archive',
        entityType: 'Client',
        entityId: id,
        detail: { reason: 'referenced', blockingRefs: decision.blockingRefs },
      });
    }

    return decision;
  });
}
