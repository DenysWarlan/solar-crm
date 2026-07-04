/**
 * Analytical reports service (FR-25, UX-DR9, UX-DR13). Aggregates four views for
 * managers: project stats, inventory value + low-stock, purchase spend, and
 * snapshot-based revenue. Only `src/modules/*` touches Prisma (AD-2).
 *
 * Money (AD-8): every sum is built from immutable price snapshots (purchase and
 * project-equipment lines) or the current catalog price (inventory value), kept
 * as `Prisma.Decimal` and emitted as fixed-2 strings so the RSC→client boundary
 * never sees a float.
 *
 * Currency (FR-25): the app stores no per-row currency — every monetary value is
 * in the single implicit currency the settings story (6.6) will lock. There is
 * therefore no mixed-currency data to sum incorrectly; `currencyGuarded` records
 * that this precondition held when the report was built.
 *
 * Ranges & bucketing (FR-25): a report spans an inclusive [from, to] day range.
 * Time series are bucketed by calendar month, or by year once the span exceeds
 * 24 months, so a very large range never explodes into hundreds of buckets.
 */
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import {
  PROJECT_STATUSES,
  TERMINAL_STATUSES,
  type ProjectStatusValue,
} from '@/modules/projects/project.service';

/** Human-readable label for a ProjectStatus enum value (NewLead → New Lead). */
function statusLabel(status: string): string {
  return status.replace(/([a-z])([A-Z])/g, '$1 $2');
}

export type Bucket = 'month' | 'year';

export interface ReportRange {
  fromISO: string;
  toISO: string;
}

export interface SeriesBucket {
  key: string;
  label: string;
  amount: string;
}

export interface ProjectStatsReport {
  total: number;
  byStatus: { status: ProjectStatusValue; label: string; count: number }[];
  active: number;
  completed: number;
  cancelled: number;
  totalCapacityKw: string;
}

export interface LowStockRow {
  equipmentId: string;
  name: string;
  available: number;
  threshold: number;
}

export interface InventoryValueReport {
  totalValue: string;
  modelCount: number;
  lowStock: LowStockRow[];
}

export interface SeriesReport {
  total: string;
  bucket: Bucket;
  buckets: SeriesBucket[];
  empty: boolean;
}

export interface RevenueReport extends SeriesReport {
  completedProjects: number;
  currencyGuarded: boolean;
}

export interface ReportsResult {
  range: ReportRange;
  bucket: Bucket;
  projectStats: ProjectStatsReport;
  inventory: InventoryValueReport;
  purchaseSpend: SeriesReport;
  revenue: RevenueReport;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function parseISODay(value: string | undefined): Date | null {
  if (!value || !ISO_DAY.test(value)) return null;
  const d = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toISODay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Whole calendar months between two UTC day-boundaries (a <= b assumed). */
function monthSpan(a: Date, b: Date): number {
  return (
    (b.getUTCFullYear() - a.getUTCFullYear()) * 12 +
    (b.getUTCMonth() - a.getUTCMonth())
  );
}

/**
 * Resolve the report window from optional query params, clamped to sane
 * defaults. Default: the first day of the month `rangeMonths - 1` months ago
 * through today (a rolling window; `rangeMonths` defaults to 12 and comes from
 * settings, FR-27). Reversed inputs are swapped, not rejected.
 */
export function resolveRange(
  fromParam?: string,
  toParam?: string,
  rangeMonths = 12,
): { range: ReportRange; from: Date; toExclusive: Date; bucket: Bucket } {
  const now = new Date();
  const today = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const months = Number.isFinite(rangeMonths) && rangeMonths >= 1 ? Math.floor(rangeMonths) : 12;
  const defaultFrom = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - (months - 1), 1),
  );

  let from = parseISODay(fromParam) ?? defaultFrom;
  let to = parseISODay(toParam) ?? today;
  if (from.getTime() > to.getTime()) {
    const t = from;
    from = to;
    to = t;
  }

  const toExclusive = new Date(to.getTime() + 86_400_000);
  const bucket: Bucket = monthSpan(from, to) > 24 ? 'year' : 'month';
  return { range: { fromISO: toISODay(from), toISO: toISODay(to) }, from, toExclusive, bucket };
}

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function bucketKey(d: Date, bucket: Bucket): string {
  const y = d.getUTCFullYear();
  if (bucket === 'year') return String(y);
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function bucketLabel(key: string, bucket: Bucket): string {
  if (bucket === 'year') return key;
  const [y, m] = key.split('-');
  return `${MONTH_NAMES[Number(m) - 1]} ${y}`;
}

/** Pre-seed every bucket in the window so the series is gap-free for charting. */
function emptySeries(from: Date, toExclusive: Date, bucket: Bucket): Map<string, Prisma.Decimal> {
  const out = new Map<string, Prisma.Decimal>();
  const cursor = new Date(
    bucket === 'year'
      ? Date.UTC(from.getUTCFullYear(), 0, 1)
      : Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1),
  );
  while (cursor.getTime() < toExclusive.getTime()) {
    out.set(bucketKey(cursor, bucket), new Prisma.Decimal(0));
    if (bucket === 'year') {
      cursor.setUTCFullYear(cursor.getUTCFullYear() + 1);
    } else {
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
  }
  return out;
}

function finalizeSeries(
  totals: Map<string, Prisma.Decimal>,
  bucket: Bucket,
): { total: string; buckets: SeriesBucket[]; empty: boolean } {
  let total = new Prisma.Decimal(0);
  const buckets: SeriesBucket[] = [];
  for (const [key, amount] of totals) {
    total = total.add(amount);
    buckets.push({ key, label: bucketLabel(key, bucket), amount: amount.toFixed(2) });
  }
  buckets.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return { total: total.toFixed(2), buckets, empty: total.isZero() };
}

async function buildProjectStats(): Promise<ProjectStatsReport> {
  const grouped = await prisma.project.groupBy({
    by: ['status'],
    _count: { _all: true },
  });
  const counts = new Map<string, number>();
  for (const g of grouped) counts.set(g.status, g._count._all);

  const byStatus = PROJECT_STATUSES.map((status) => ({
    status,
    label: statusLabel(status),
    count: counts.get(status) ?? 0,
  }));

  const total = byStatus.reduce((n, s) => n + s.count, 0);
  const completed = counts.get('Completed') ?? 0;
  const cancelled = counts.get('Cancelled') ?? 0;
  const active = byStatus
    .filter((s) => !TERMINAL_STATUSES.has(s.status))
    .reduce((n, s) => n + s.count, 0);

  const capacityAgg = await prisma.project.aggregate({ _sum: { capacityKw: true } });
  const totalCapacityKw = (capacityAgg._sum.capacityKw ?? new Prisma.Decimal(0)).toFixed(2);

  return { total, byStatus, active, completed, cancelled, totalCapacityKw };
}

async function buildInventoryValue(
  defaultLowStockThreshold?: number,
): Promise<InventoryValueReport> {
  const items = await prisma.inventoryItem.findMany({
    // Match the inventory view (AD-10): archived models are hidden from stock
    // value, catalog count, and low-stock alike, so the two screens agree.
    where: { equipment: { archivedAt: null } },
    select: {
      total: true,
      available: true,
      lowStockThreshold: true,
      equipment: { select: { id: true, manufacturer: true, model: true, price: true } },
    },
  });

  // Effective threshold matches the inventory view (FR-13/FR-27): per-item
  // threshold, falling back to the org default from settings, with an
  // at-or-below (`<=`) comparison so the two screens never disagree.
  const fallback =
    typeof defaultLowStockThreshold === 'number' && defaultLowStockThreshold >= 0
      ? Math.floor(defaultLowStockThreshold)
      : null;

  let totalValue = new Prisma.Decimal(0);
  const lowStock: LowStockRow[] = [];
  for (const it of items) {
    totalValue = totalValue.add(it.equipment.price.mul(it.total));
    const effective = it.lowStockThreshold ?? fallback;
    if (effective != null && it.available <= effective) {
      lowStock.push({
        equipmentId: it.equipment.id,
        name: `${it.equipment.manufacturer} ${it.equipment.model}`,
        available: it.available,
        threshold: effective,
      });
    }
  }
  lowStock.sort((a, b) => a.available - b.available);

  return { totalValue: totalValue.toFixed(2), modelCount: items.length, lowStock };
}

async function buildPurchaseSpend(
  from: Date,
  toExclusive: Date,
  bucket: Bucket,
): Promise<SeriesReport> {
  const rows = await prisma.purchaseItem.findMany({
    where: { purchase: { status: 'Posted', purchaseDate: { gte: from, lt: toExclusive } } },
    select: {
      quantity: true,
      unitPriceSnapshot: true,
      purchase: { select: { purchaseDate: true } },
    },
  });

  const totals = emptySeries(from, toExclusive, bucket);
  for (const r of rows) {
    const key = bucketKey(r.purchase.purchaseDate, bucket);
    const prev = totals.get(key) ?? new Prisma.Decimal(0);
    totals.set(key, prev.add(r.unitPriceSnapshot.mul(r.quantity)));
  }
  return { bucket, ...finalizeSeries(totals, bucket) };
}

async function buildRevenue(
  from: Date,
  toExclusive: Date,
  bucket: Bucket,
): Promise<RevenueReport> {
  // Revenue is recognized per project currently in `Completed`, valued at its
  // immutable snapshot line totals and attributed to the day it last reached
  // Completed (the authoritative status_change activity, falling back to the
  // row's updatedAt for legacy/seed data with no activity trail).
  const completed = await prisma.project.findMany({
    where: { status: 'Completed' },
    select: { id: true, updatedAt: true },
  });

  const totals = emptySeries(from, toExclusive, bucket);
  if (completed.length === 0) {
    return {
      bucket,
      ...finalizeSeries(totals, bucket),
      completedProjects: 0,
      currencyGuarded: true,
    };
  }

  const ids = completed.map((p) => p.id);

  // groupBy can't multiply two columns, so sum snapshot*qty per project in JS.
  const lines = await prisma.projectEquipment.findMany({
    where: { projectId: { in: ids } },
    select: { projectId: true, quantity: true, unitPriceSnapshot: true },
  });
  const valueByProject = new Map<string, Prisma.Decimal>();
  for (const l of lines) {
    const prev = valueByProject.get(l.projectId) ?? new Prisma.Decimal(0);
    valueByProject.set(l.projectId, prev.add(l.unitPriceSnapshot.mul(l.quantity)));
  }

  const completionEvents = await prisma.activityLog.findMany({
    where: {
      action: 'project.status_change',
      entityType: 'Project',
      entityId: { in: ids },
      detail: { path: ['to'], equals: 'Completed' },
    },
    select: { entityId: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
  const completionDate = new Map<string, Date>();
  for (const ev of completionEvents) {
    if (ev.entityId && !completionDate.has(ev.entityId)) {
      completionDate.set(ev.entityId, ev.createdAt);
    }
  }

  let counted = 0;
  for (const p of completed) {
    const when = completionDate.get(p.id) ?? p.updatedAt;
    if (when.getTime() < from.getTime() || when.getTime() >= toExclusive.getTime()) continue;
    const value = valueByProject.get(p.id) ?? new Prisma.Decimal(0);
    const key = bucketKey(when, bucket);
    const prev = totals.get(key) ?? new Prisma.Decimal(0);
    totals.set(key, prev.add(value));
    counted += 1;
  }

  return {
    bucket,
    ...finalizeSeries(totals, bucket),
    completedProjects: counted,
    currencyGuarded: true,
  };
}

/** Build the full reports payload for the resolved window. */
export async function getReports(
  fromParam?: string,
  toParam?: string,
  rangeMonths = 12,
  defaultLowStockThreshold?: number,
): Promise<ReportsResult> {
  const { range, from, toExclusive, bucket } = resolveRange(fromParam, toParam, rangeMonths);
  const [projectStats, inventory, purchaseSpend, revenue] = await Promise.all([
    buildProjectStats(),
    buildInventoryValue(defaultLowStockThreshold),
    buildPurchaseSpend(from, toExclusive, bucket),
    buildRevenue(from, toExclusive, bucket),
  ]);
  return { range, bucket, projectStats, inventory, purchaseSpend, revenue };
}
