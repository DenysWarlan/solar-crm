import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { Role } from '@/lib/rbac';
import type { DashboardMetric, MetricKey } from '@/modules/dashboard/dashboard.service';

interface CardMeta {
  label: string;
  href: string;
  /** Guided text shown when the metric is backed but currently zero. */
  emptyHint: string;
  /** Guided text shown when the metric's data model has not shipped yet. */
  soonHint: string;
}

const CARD_META: Record<MetricKey, CardMeta> = {
  clients: {
    label: 'Total clients',
    href: '/clients',
    emptyHint: 'No clients yet — add your first',
    soonHint: '',
  },
  projects: {
    label: 'Active projects',
    href: '/projects',
    emptyHint: 'No active projects',
    soonHint: 'Arrives in Epic 2',
  },
  inventory: {
    label: 'Inventory status',
    href: '/inventory',
    emptyHint: 'No stock tracked',
    soonHint: 'Arrives in Epic 3',
  },
  revenue: {
    label: 'Revenue',
    href: '/reports',
    emptyHint: 'No revenue yet',
    soonHint: 'Arrives in Epic 4',
  },
  installs: {
    label: 'Upcoming installations',
    href: '/calendar',
    emptyHint: 'None scheduled',
    soonHint: 'Arrives in Epic 2',
  },
  purchases: {
    label: 'Recent purchases',
    href: '/purchases',
    emptyHint: 'No purchases yet',
    soonHint: 'Arrives in Epic 4',
  },
};

/**
 * Which cards each role sees (FR-3). Every role has read on these capabilities;
 * the curation reflects what the role actually cares about at a glance.
 */
const ROLE_CARDS: Record<Role, MetricKey[]> = {
  Admin: ['clients', 'projects', 'inventory', 'revenue', 'installs', 'purchases'],
  SalesRep: ['clients', 'projects', 'revenue', 'installs'],
  OperationsManager: ['projects', 'installs', 'inventory'],
  WarehouseManager: ['inventory', 'purchases', 'projects'],
  Viewer: ['clients', 'projects', 'installs'],
};

function MetricCard({ metric }: { metric: DashboardMetric }) {
  const meta = CARD_META[metric.key];
  const isZero = metric.available && metric.value === 0;

  return (
    <Link
      href={meta.href}
      className="group relative flex flex-col justify-between gap-6 rounded-xl border border-border bg-background p-5 outline-none transition-colors hover:border-primary/50 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-muted-foreground">{meta.label}</span>
        <ArrowUpRight
          className="h-4 w-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
          aria-hidden="true"
        />
      </div>
      {!metric.available ? (
        <p className="text-sm text-muted-foreground">{meta.soonHint}</p>
      ) : isZero ? (
        <p className="text-sm text-muted-foreground">{meta.emptyHint}</p>
      ) : (
        <p className="text-3xl font-semibold tabular-nums tracking-tight text-foreground">
          {metric.value?.toLocaleString()}
        </p>
      )}
    </Link>
  );
}

/** Role-scoped metric grid (FR-3, UX-DR9). Cards click through to their list. */
export function MetricCards({
  role,
  metrics,
}: {
  role: Role;
  metrics: Record<MetricKey, DashboardMetric>;
}) {
  const keys = ROLE_CARDS[role];
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {keys.map((key) => (
        <MetricCard key={key} metric={metrics[key]} />
      ))}
    </div>
  );
}
