'use client';

import { useCallback, useTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  EQUIPMENT_CATEGORIES,
  categoryLabel,
  type EquipmentListRow,
  type EquipmentCategoryValue,
} from '@/modules/equipment/equipment.service';

const controlClass =
  'h-9 rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

/**
 * Equipment catalog table (FR-11, UX-DR3). Rendering only — filtering and
 * pagination are server-side; the category select and Include-archived toggle
 * rewrite the URL and let the server component re-query. Each row links to the
 * equipment detail. Archived rows (shown only when the toggle is on) are muted
 * and carry an "Archived" badge so status is not conveyed by color alone.
 */
export function EquipmentTable({
  rows,
  total,
  page,
  pageCount,
  pageSize,
  category,
  includeArchived,
}: {
  rows: EquipmentListRow[];
  total: number;
  page: number;
  pageCount: number;
  pageSize: number;
  category: EquipmentCategoryValue | null;
  includeArchived: boolean;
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

  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Category
          <select
            className={controlClass}
            value={category ?? ''}
            onChange={(e) => pushParams({ category: e.target.value || null, page: null })}
          >
            <option value="">All categories</option>
            {EQUIPMENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-input"
            checked={includeArchived}
            onChange={(e) => pushParams({ includeArchived: e.target.checked ? '1' : null, page: null })}
          />
          Include archived
        </label>
        {category || includeArchived ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => pushParams({ category: null, includeArchived: null, page: null })}
          >
            Clear filters
          </Button>
        ) : null}
      </div>

      <div className="overflow-hidden rounded-xl border border-border" aria-busy={isPending}>
        <div className="max-h-[65vh] overflow-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur">
              <tr>
                <th scope="col" className="border-b border-border px-4 py-2.5 text-left font-medium text-muted-foreground">
                  Manufacturer
                </th>
                <th scope="col" className="border-b border-border px-4 py-2.5 text-left font-medium text-muted-foreground">
                  Model
                </th>
                <th scope="col" className="border-b border-border px-4 py-2.5 text-left font-medium text-muted-foreground">
                  Category
                </th>
                <th scope="col" className="border-b border-border px-4 py-2.5 text-right font-medium text-muted-foreground">
                  Client price
                </th>
                <th scope="col" className="border-b border-border px-4 py-2.5 text-right font-medium text-muted-foreground">
                  Available
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="h-24 px-4 text-center text-muted-foreground">
                    No equipment matches this filter.
                  </td>
                </tr>
              ) : null}
              {rows.map((e) => (
                <tr
                  key={e.id}
                  className={cn(
                    'h-11 border-b border-border last:border-0 hover:bg-muted/50',
                    e.archivedAt ? 'bg-muted/40 text-muted-foreground' : '',
                  )}
                >
                  <td className="px-4 align-middle font-medium text-foreground">
                    <Link
                      href={`/equipment/${e.id}`}
                      className="underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                      {e.manufacturer}
                    </Link>
                  </td>
                  <td className="px-4 align-middle">
                    <span className="inline-flex items-center gap-2">
                      {e.model}
                      {e.archivedAt ? (
                        <span className="inline-flex items-center rounded-full border border-border bg-background px-2 py-0.5 text-xs font-medium">
                          Archived
                        </span>
                      ) : null}
                    </span>
                  </td>
                  <td className="px-4 align-middle text-muted-foreground">{categoryLabel(e.category)}</td>
                  <td className="px-4 text-right align-middle tabular-nums">{e.price}</td>
                  <td className="px-4 text-right align-middle tabular-nums">{e.available}</td>
                </tr>
              ))}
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
