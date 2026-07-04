/**
 * Dashboard metrics service (FR-3, NFR-1). Domain services are the only database
 * callers (AD-2). Each metric is aggregated cheaply so the whole dashboard stays
 * within the NFR-1 <1s budget.
 *
 * Epic 1 only models Clients, so `clients` is the sole live metric; the others
 * are surfaced as guided "arrives in Epic N" cards (their data models land in
 * Epics 2–4) rather than a misleading zero. As each model ships, replace the
 * corresponding branch here with its real aggregate.
 */
import { prisma } from '@/lib/db';
import { archiveWhere } from '@/lib/db/archive';

export type MetricKey =
  | 'clients'
  | 'projects'
  | 'inventory'
  | 'revenue'
  | 'installs'
  | 'purchases';

export interface DashboardMetric {
  key: MetricKey;
  /** Non-null when the metric's data model exists; null → not-yet-available. */
  value: number | null;
  available: boolean;
}

/** Live aggregates. Only `clients` is backed by a model in Epic 1. */
export async function getDashboardMetrics(): Promise<Record<MetricKey, DashboardMetric>> {
  const totalClients = await prisma.client.count({ where: archiveWhere(false) });

  return {
    clients: { key: 'clients', value: totalClients, available: true },
    projects: { key: 'projects', value: null, available: false },
    inventory: { key: 'inventory', value: null, available: false },
    revenue: { key: 'revenue', value: null, available: false },
    installs: { key: 'installs', value: null, available: false },
    purchases: { key: 'purchases', value: null, available: false },
  };
}
