'use client';

import { Fragment, useCallback, useTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  PROJECT_STATUSES,
  TERMINAL_STATUSES,
  type ProjectListRow,
  type ProjectStatusValue,
} from '@/modules/projects/project.service';
import { statusLabel } from './status-label';

export interface ClientFilterOption {
  id: string;
  name: string;
}

const controlClass =
  'h-9 rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

function formatDate(value: Date | string | null): string {
  if (!value) return '—';
  return new Date(value).toISOString().slice(0, 10);
}

const SORT_HEADERS: Array<{ id: string; label: string; sortable: boolean; align?: 'right' }> = [
  { id: 'client', label: 'Client', sortable: true },
  { id: 'address', label: 'Address', sortable: false },
  { id: 'capacity', label: 'Capacity (kW)', sortable: true, align: 'right' },
  { id: 'installDate', label: 'Install date', sortable: true },
];

/**
 * Project list (FR-7, UX-DR3). Rendering only — grouping, sorting, filtering and
 * pagination are performed server-side; every control rewrites the URL search
 * params and lets the server component re-query. Rows arrive pre-grouped by
 * status (primary sort), so a group header is emitted whenever the status
 * changes. Terminal groups (Completed/Cancelled) are visually distinct, and
 * status is conveyed by a badge + label — never color alone.
 */
export function ProjectsTable({
  rows,
  total,
  page,
  pageCount,
  pageSize,
  sort,
  dir,
  status,
  clientId,
  clients,
}: {
  rows: ProjectListRow[];
  total: number;
  page: number;
  pageCount: number;
  pageSize: number;
  sort: string;
  dir: 'asc' | 'desc';
  status: ProjectStatusValue | null;
  clientId: string | null;
  clients: ClientFilterOption[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const pushParams = useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === '') next.delete(key);
        else next.set(key, value);
      }
      const query = next.toString();
      startTransition(() => {
        router.push(query ? `${pathname}?${query}` : pathname);
      });
    },
    [pathname, router, searchParams],
  );

  const toggleSort = useCallback(
    (column: string) => {
      const nextDir = sort === column && dir === 'asc' ? 'desc' : 'asc';
      pushParams({ sort: column, dir: nextDir, page: null });
    },
    [sort, dir, pushParams],
  );

  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  let lastStatus: ProjectStatusValue | null = null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Status
          <select
            className={controlClass}
            value={status ?? ''}
            onChange={(e) => pushParams({ status: e.target.value || null, page: null })}
          >
            <option value="">All statuses</option>
            {PROJECT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Client
          <select
            className={controlClass}
            value={clientId ?? ''}
            onChange={(e) => pushParams({ clientId: e.target.value || null, page: null })}
          >
            <option value="">All clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Install from
          <input
            type="date"
            className={controlClass}
            defaultValue={searchParams.get('installDateFrom') ?? ''}
            onChange={(e) => pushParams({ installDateFrom: e.target.value || null, page: null })}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Install to
          <input
            type="date"
            className={controlClass}
            defaultValue={searchParams.get('installDateTo') ?? ''}
            onChange={(e) => pushParams({ installDateTo: e.target.value || null, page: null })}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Min kW
          <input
            type="number"
            min="0"
            step="0.01"
            className={cn(controlClass, 'w-24')}
            defaultValue={searchParams.get('capacityMin') ?? ''}
            onChange={(e) => pushParams({ capacityMin: e.target.value || null, page: null })}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Max kW
          <input
            type="number"
            min="0"
            step="0.01"
            className={cn(controlClass, 'w-24')}
            defaultValue={searchParams.get('capacityMax') ?? ''}
            onChange={(e) => pushParams({ capacityMax: e.target.value || null, page: null })}
          />
        </label>
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            pushParams({
              status: null,
              clientId: null,
              installDateFrom: null,
              installDateTo: null,
              capacityMin: null,
              capacityMax: null,
              page: null,
            })
          }
        >
          Clear filters
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-border" aria-busy={isPending}>
        <div className="max-h-[65vh] overflow-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur">
              <tr>
                {SORT_HEADERS.map((h) => {
                  const active = sort === h.id;
                  return (
                    <th
                      key={h.id}
                      scope="col"
                      aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                      className={cn(
                        'border-b border-border px-4 py-2.5 font-medium text-muted-foreground',
                        h.align === 'right' ? 'text-right' : 'text-left',
                      )}
                    >
                      {h.sortable ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(h.id)}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                            h.align === 'right' ? 'flex-row-reverse' : '',
                          )}
                        >
                          {h.label}
                          {active ? (
                            dir === 'asc' ? (
                              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                            )
                          ) : (
                            <ChevronsUpDown className="h-3.5 w-3.5 opacity-50" aria-hidden="true" />
                          )}
                        </button>
                      ) : (
                        h.label
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={SORT_HEADERS.length} className="h-24 px-4 text-center text-muted-foreground">
                    No projects match your filters.
                  </td>
                </tr>
              ) : null}
              {rows.map((p) => {
                const newGroup = p.status !== lastStatus;
                lastStatus = p.status;
                const terminal = TERMINAL_STATUSES.has(p.status);
                return (
                  <Fragment key={p.id}>
                    {newGroup ? (
                      <tr>
                        <th
                          colSpan={SORT_HEADERS.length}
                          scope="colgroup"
                          className={cn(
                            'border-b border-border px-4 py-2 text-left text-xs font-semibold',
                            terminal ? 'bg-muted text-muted-foreground' : 'bg-primary/5 text-foreground',
                          )}
                        >
                          <span className="inline-flex items-center gap-2">
                            <span
                              className={cn(
                                'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium',
                                terminal ? 'border-border bg-background' : 'border-primary/40 bg-primary/10',
                              )}
                            >
                              {statusLabel(p.status)}
                            </span>
                            {terminal ? <span className="font-normal">terminal</span> : null}
                          </span>
                        </th>
                      </tr>
                    ) : null}
                    <tr className="h-11 border-b border-border last:border-0 hover:bg-muted/50">
                      <td className="px-4 align-middle font-medium text-foreground">
                        <Link
                          href={`/projects/${p.id}`}
                          className="underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                        >
                          {p.clientName}
                        </Link>
                      </td>
                      <td className="px-4 align-middle text-muted-foreground">{p.addressLine}</td>
                      <td className="px-4 text-right align-middle tabular-nums">{p.capacityKw}</td>
                      <td className="px-4 align-middle tabular-nums text-muted-foreground">
                        {formatDate(p.installDate)}
                      </td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <p aria-live="polite">{total === 0 ? 'No results' : `${from}–${to} of ${total}`}</p>
        <div className="flex items-center gap-2">
          <span>
            Page {page} of {pageCount}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1 || isPending}
            onClick={() => pushParams({ page: String(page - 1) })}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= pageCount || isPending}
            onClick={() => pushParams({ page: String(page + 1) })}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
