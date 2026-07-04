import { redirect } from 'next/navigation';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import {
  getReports,
  type SeriesReport,
  type SeriesBucket,
} from '@/modules/reports/reports.service';
import { getSettings } from '@/modules/settings/settings.service';

export const metadata = { title: 'Reports · Solar Installation CRM' };

function money(value: string): string {
  const n = Number(value);
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Accessible bar chart (UX-DR13): the SVG-free bar row is decorative
 * (`aria-hidden`), and the `<table>` below carries the real data for screen
 * readers and as a no-JS fallback. Empty ranges render an empty state, never a
 * broken/zero-height chart.
 */
function TimeSeriesChart({
  report,
  title,
  unitLabel,
  currency,
}: {
  report: SeriesReport;
  title: string;
  unitLabel: string;
  currency: string;
}) {
  if (report.empty) {
    return (
      <div className="rounded-md border border-dashed border-border p-6 text-sm text-muted-foreground">
        No {title.toLowerCase()} in the selected range.
      </div>
    );
  }

  const max = report.buckets.reduce((m, b) => Math.max(m, Number(b.amount)), 0);
  const bucketWord = report.bucket === 'year' ? 'Year' : 'Month';

  return (
    <div className="space-y-4">
      <div
        className="flex items-end gap-1.5 overflow-x-auto rounded-md border border-border p-3"
        aria-hidden="true"
      >
        {report.buckets.map((b: SeriesBucket) => {
          const amount = Number(b.amount);
          const pct = max > 0 ? Math.max(2, Math.round((amount / max) * 100)) : 2;
          return (
            <div key={b.key} className="flex min-w-8 flex-1 flex-col items-center gap-1">
              <div className="flex h-32 w-full items-end">
                <div
                  className="w-full rounded-t bg-primary/70"
                  style={{ height: `${pct}%` }}
                  title={`${b.label}: ${money(b.amount)} ${currency}`}
                />
              </div>
              <span className="truncate text-[10px] text-muted-foreground">{b.label}</span>
            </div>
          );
        })}
      </div>

      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">
          {title} by {bucketWord.toLowerCase()} ({unitLabel})
        </caption>
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            <th scope="col" className="py-1.5 pr-4 font-medium">{bucketWord}</th>
            <th scope="col" className="py-1.5 text-right font-medium">{unitLabel}</th>
          </tr>
        </thead>
        <tbody>
          {report.buckets.map((b) => (
            <tr key={b.key} className="border-b border-border/60 last:border-0">
              <th scope="row" className="py-1.5 pr-4 font-normal text-foreground">{b.label}</th>
              <td className="py-1.5 text-right tabular-nums text-foreground">{money(b.amount)} {currency}</td>
            </tr>
          ))}
          <tr className="border-t border-border font-medium">
            <th scope="row" className="py-1.5 pr-4">Total</th>
            <td className="py-1.5 text-right tabular-nums">{money(report.total)} {currency}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border p-3">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-lg font-semibold tabular-nums text-foreground">{value}</dd>
    </div>
  );
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  try {
    await requireRole('reports', 'read');
  } catch (err) {
    if (err instanceof AuthorizationError) redirect('/dashboard');
    throw err;
  }

  const { from, to } = await searchParams;
  const settings = await getSettings();
  const currency = settings.defaultCurrency;
  const { range, bucket, projectStats, inventory, purchaseSpend, revenue } = await getReports(
    from,
    to,
    settings.reportingRangeMonths,
    settings.defaultLowStockThreshold,
  );

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>
        <p className="text-sm text-muted-foreground">
          Business metrics across projects, inventory, spend, and revenue.
        </p>
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-md border border-border p-3">
        <div className="space-y-1">
          <label htmlFor="from" className="block text-xs font-medium text-muted-foreground">From</label>
          <input
            id="from"
            name="from"
            type="date"
            defaultValue={range.fromISO}
            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="to" className="block text-xs font-medium text-muted-foreground">To</label>
          <input
            id="to"
            name="to"
            type="date"
            defaultValue={range.toISO}
            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground"
        >
          Apply
        </button>
        <p className="text-xs text-muted-foreground">
          Time series bucketed by {bucket === 'year' ? 'year' : 'month'}.
        </p>
      </form>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">Project stats</h2>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="Total projects" value={String(projectStats.total)} />
          <StatCard label="Active" value={String(projectStats.active)} />
          <StatCard label="Completed" value={String(projectStats.completed)} />
          <StatCard label="Cancelled" value={String(projectStats.cancelled)} />
        </dl>
        {projectStats.total === 0 ? (
          <p className="text-sm text-muted-foreground">No projects yet.</p>
        ) : (
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">Project count by status</caption>
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th scope="col" className="py-1.5 pr-4 font-medium">Status</th>
                <th scope="col" className="py-1.5 text-right font-medium">Projects</th>
              </tr>
            </thead>
            <tbody>
              {projectStats.byStatus.map((s) => (
                <tr key={s.status} className="border-b border-border/60 last:border-0">
                  <th scope="row" className="py-1.5 pr-4 font-normal text-foreground">{s.label}</th>
                  <td className="py-1.5 text-right tabular-nums text-foreground">{s.count}</td>
                </tr>
              ))}
              <tr className="border-t border-border font-medium">
                <th scope="row" className="py-1.5 pr-4">Total capacity</th>
                <td className="py-1.5 text-right tabular-nums">{money(projectStats.totalCapacityKw)} kW</td>
              </tr>
            </tbody>
          </table>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">Inventory value &amp; low stock</h2>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <StatCard label="Stock value (at list price)" value={`${money(inventory.totalValue)} ${currency}`} />
          <StatCard label="Catalog models" value={String(inventory.modelCount)} />
          <StatCard label="Low-stock models" value={String(inventory.lowStock.length)} />
        </dl>
        {inventory.lowStock.length === 0 ? (
          <p className="text-sm text-muted-foreground">No models are below their low-stock threshold.</p>
        ) : (
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">Models below their low-stock threshold</caption>
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th scope="col" className="py-1.5 pr-4 font-medium">Model</th>
                <th scope="col" className="py-1.5 pr-4 text-right font-medium">Available</th>
                <th scope="col" className="py-1.5 text-right font-medium">Threshold</th>
              </tr>
            </thead>
            <tbody>
              {inventory.lowStock.map((r) => (
                <tr key={r.equipmentId} className="border-b border-border/60 last:border-0">
                  <th scope="row" className="py-1.5 pr-4 font-normal text-foreground">{r.name}</th>
                  <td className="py-1.5 pr-4 text-right tabular-nums text-destructive">{r.available}</td>
                  <td className="py-1.5 text-right tabular-nums text-muted-foreground">{r.threshold}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">Purchase spend</h2>
        <TimeSeriesChart report={purchaseSpend} title="Purchase spend" unitLabel="Spend" currency={currency} />
      </section>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">Revenue (completed projects)</h2>
          <span className="text-xs text-muted-foreground">
            {revenue.completedProjects} completed in range · {currency}
          </span>
        </div>
        <TimeSeriesChart report={revenue} title="Revenue" unitLabel="Revenue" currency={currency} />
      </section>
    </div>
  );
}
