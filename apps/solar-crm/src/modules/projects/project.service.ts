/**
 * Projects domain service (FR-10, AD-2). The UI/Server-Action layer calls these
 * functions; only `src/modules/*` may touch Prisma directly.
 *
 * Story 2.1 establishes creation: a project is permanently bound to one client
 * and one of that client's *active* installation addresses. The binding is
 * immutable (no re-parenting) — enforced by never exposing a client/address
 * change here and by `onDelete: Restrict` on both foreign keys (AD-10).
 */
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { archiveWhere } from '@/lib/db/archive';
import {
  recordActivity,
  listActivityForEntity,
  type ActivityEntry,
} from '@/modules/activity/activity.service';

/** Active clients for the project-create client selector (archived hidden, AD-10). */
export function listActiveClientsForPicker() {
  return prisma.client.findMany({
    where: archiveWhere(false),
    orderBy: { name: 'asc' },
    select: { id: true, name: true },
  });
}

export interface AddressOption {
  id: string;
  label: string | null;
  line1: string;
  city: string;
}

/**
 * A client's active installation addresses for the address picker. Returns []
 * for an unknown/archived client so the caller can render an empty picker.
 */
export function getClientActiveAddresses(clientId: string): Promise<AddressOption[]> {
  return prisma.installationAddress.findMany({
    where: { clientId, archivedAt: null },
    orderBy: { createdAt: 'asc' },
    select: { id: true, label: true, line1: true, city: true },
  });
}

/** The eight governed statuses in pipeline order (FR-9). Terminal set below. */
export const PROJECT_STATUSES = [
  'NewLead',
  'Contacted',
  'OfferSent',
  'ContractSigned',
  'InstallationPlanned',
  'InProgress',
  'Completed',
  'Cancelled',
] as const;
export type ProjectStatusValue = (typeof PROJECT_STATUSES)[number];

/** Terminal statuses render visually distinct (FR-7) — no further transitions. */
export const TERMINAL_STATUSES = new Set<ProjectStatusValue>(['Completed', 'Cancelled']);

function isProjectStatus(v: string | undefined): v is ProjectStatusValue {
  return !!v && (PROJECT_STATUSES as readonly string[]).includes(v);
}

/** Columns a caller may sort by; anything else falls back to `status`. */
export const PROJECT_SORT_COLUMNS = ['status', 'client', 'installDate', 'capacity'] as const;
export type ProjectSortColumn = (typeof PROJECT_SORT_COLUMNS)[number];

export const DEFAULT_PROJECT_PAGE_SIZE = 20;

export interface ProjectListRow {
  id: string;
  clientId: string;
  clientName: string;
  addressLine: string;
  capacityKw: string;
  status: ProjectStatusValue;
  installDate: Date | null;
  createdAt: Date;
}

export interface ProjectListQuery {
  status?: string;
  clientId?: string;
  installDateFrom?: string;
  installDateTo?: string;
  capacityMin?: string;
  capacityMax?: string;
  sort?: string;
  dir?: string;
  page?: number;
  pageSize?: number;
}

export interface ProjectListResult {
  rows: ProjectListRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  sort: ProjectSortColumn;
  dir: 'asc' | 'desc';
  status: ProjectStatusValue | null;
  clientId: string | null;
}

function normalizeProjectSort(sort?: string): ProjectSortColumn {
  return (PROJECT_SORT_COLUMNS as readonly string[]).includes(sort ?? '')
    ? (sort as ProjectSortColumn)
    : 'status';
}

/** A valid Date from a YYYY-MM-DD (or ISO) string, else undefined. */
function parseDate(v?: string): Date | undefined {
  if (!v) return undefined;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function parseDecimal(v?: string): Prisma.Decimal | undefined {
  if (v === undefined || v.trim() === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? new Prisma.Decimal(v) : undefined;
}

/**
 * Server-side project list (FR-7, NFR-1, UX-DR3). Rows are always grouped by
 * status: the primary sort is the ProjectStatus enum in pipeline order (its
 * declaration order in the schema), so the caller can render group headers as
 * the status changes across a paginated page. The chosen sort column orders
 * rows *within* each status group — except `status`, which flips the group
 * order itself. Filters (status, client, install-date range, capacity range)
 * and pagination are all applied in the database.
 */
export async function listProjectsPage(query: ProjectListQuery = {}): Promise<ProjectListResult> {
  const sort = normalizeProjectSort(query.sort);
  const dir: 'asc' | 'desc' = query.dir === 'desc' ? 'desc' : 'asc';
  const pageSize =
    query.pageSize && query.pageSize > 0 && query.pageSize <= 100
      ? Math.floor(query.pageSize)
      : DEFAULT_PROJECT_PAGE_SIZE;

  const status = isProjectStatus(query.status) ? query.status : null;
  const clientId = query.clientId && query.clientId.trim() !== '' ? query.clientId : null;
  const from = parseDate(query.installDateFrom);
  const to = parseDate(query.installDateTo);
  const capMin = parseDecimal(query.capacityMin);
  const capMax = parseDecimal(query.capacityMax);

  const where: Prisma.ProjectWhereInput = {
    ...(status ? { status } : {}),
    ...(clientId ? { clientId } : {}),
    ...(from || to
      ? { installDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
      : {}),
    ...(capMin || capMax
      ? { capacityKw: { ...(capMin ? { gte: capMin } : {}), ...(capMax ? { lte: capMax } : {}) } }
      : {}),
  };

  // Grouping key first (status), then the chosen secondary sort. When the user
  // sorts by status, the status direction itself flips; otherwise the pipeline
  // order is fixed ascending and the secondary column carries the direction.
  const statusDir: 'asc' | 'desc' = sort === 'status' ? dir : 'asc';
  const secondary: Prisma.ProjectOrderByWithRelationInput[] =
    sort === 'client'
      ? [{ client: { name: dir } }]
      : sort === 'installDate'
        ? [{ installDate: dir }]
        : sort === 'capacity'
          ? [{ capacityKw: dir }]
          : [{ createdAt: 'desc' }];
  const orderBy: Prisma.ProjectOrderByWithRelationInput[] = [{ status: statusDir }, ...secondary];

  const total = await prisma.project.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Math.floor(query.page ?? 1)), pageCount);

  const rows = await prisma.project.findMany({
    where,
    orderBy,
    skip: (page - 1) * pageSize,
    take: pageSize,
    include: {
      client: { select: { name: true } },
      installationAddress: { select: { label: true, line1: true, city: true } },
    },
  });

  return {
    rows: rows.map((p) => ({
      id: p.id,
      clientId: p.clientId,
      clientName: p.client.name,
      addressLine: `${p.installationAddress.label ? `${p.installationAddress.label} — ` : ''}${p.installationAddress.line1}, ${p.installationAddress.city}`,
      capacityKw: p.capacityKw.toFixed(2),
      status: p.status as ProjectStatusValue,
      installDate: p.installDate,
      createdAt: p.createdAt,
    })),
    total,
    page,
    pageSize,
    pageCount,
    sort,
    dir,
    status,
    clientId,
  };
}

export interface CreateProjectInput {
  clientId: string;
  installationAddressId: string;
  /** Decimal string, validated positive by the Zod schema. */
  capacityKw: string;
}

export interface ProjectDetail {
  id: string;
  clientId: string;
  clientName: string;
  installationAddressId: string;
  addressLine: string;
  capacityKw: string;
  status: ProjectStatusValue;
  installDate: Date | null;
  /** Last day of the installation range (inclusive); null = single-day. */
  installEndDate: Date | null;
  /** Completed installation-checklist step keys (see INSTALL_STEPS). */
  installSteps: string[];
  createdAt: Date;
  updatedAt: Date;
}

/** Full project detail for the detail page (FR-8). Null when not found. */
export async function getProjectDetail(id: string): Promise<ProjectDetail | null> {
  const p = await prisma.project.findUnique({
    where: { id },
    include: {
      client: { select: { name: true } },
      installationAddress: { select: { label: true, line1: true, line2: true, city: true, region: true, postalCode: true, country: true } },
    },
  });
  if (!p) return null;
  const a = p.installationAddress;
  const addressLine = [a.label ? `${a.label} —` : null, a.line1, a.line2, a.city, a.region, a.postalCode, a.country]
    .filter(Boolean)
    .join(', ')
    .replace(' —,', ' —');
  return {
    id: p.id,
    clientId: p.clientId,
    clientName: p.client.name,
    installationAddressId: p.installationAddressId,
    addressLine,
    capacityKw: p.capacityKw.toFixed(2),
    status: p.status as ProjectStatusValue,
    installDate: p.installDate,
    installEndDate: p.installEndDate,
    installSteps: p.installSteps,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

/** Reverse-chronological activity for a project's detail Activity tab (FR-8). */
export function getProjectActivity(id: string): Promise<ActivityEntry[]> {
  return listActivityForEntity(prisma, 'Project', id);
}

export class ProjectValidationError extends Error {}

/**
 * Create a project (FR-10). Re-validates server-side that the chosen address
 * still belongs to the client AND is active — rejecting with a clear message if
 * the address was archived or re-assigned since the form loaded. Status defaults
 * to New Lead; the creation is logged in the same transaction (AD-9).
 */
export function createProject(input: CreateProjectInput, actorId?: string | null) {
  return prisma.$transaction(async (tx) => {
    const address = await tx.installationAddress.findUnique({
      where: { id: input.installationAddressId },
      select: { clientId: true, archivedAt: true },
    });

    if (!address || address.clientId !== input.clientId) {
      throw new ProjectValidationError(
        'The selected address does not belong to this client. Please pick an address again.',
      );
    }
    if (address.archivedAt !== null) {
      throw new ProjectValidationError(
        'The selected address has been archived. Please pick an active address.',
      );
    }

    const project = await tx.project.create({
      data: {
        clientId: input.clientId,
        installationAddressId: input.installationAddressId,
        capacityKw: new Prisma.Decimal(input.capacityKw),
      },
    });

    await recordActivity(tx, {
      actorId,
      action: 'project.create',
      entityType: 'Project',
      entityId: project.id,
      detail: { clientId: input.clientId, capacityKw: input.capacityKw },
    });

    return project;
  });
}
