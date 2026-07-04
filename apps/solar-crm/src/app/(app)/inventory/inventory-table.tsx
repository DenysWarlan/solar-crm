'use client';

import { useCallback, useTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { EQUIPMENT_CATEGORIES, categoryLabel, type EquipmentCategoryValue } from '@/lib/schemas';
import type { InventoryRow } from '@/modules/inventory/inventory.service';

const controlClass =
  'h-9 rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

/**
 * Inventory stock table (FR-13, UX-DR8). Rendering only — filtering and
 * pagination are server-side. Each row shows the three live counters
 * (Total/Available/Reserved, right-aligned tabular numerics) and a low-stock
 * badge when a threshold is set and Available has fallen to it. The badge pairs
 * an icon with text so status is not conveyed by color alone.
 */
export function InventoryTable({
  rows,
  total,
  page,
  pageCount,
  pageSize,
  category,
  lowStockOnly,
}: {
  rows: InventoryRow[];
  total: number;
  page: number;
  pageCount: number;
  pageSize: number;
  category: EquipmentCategoryValue | null;
  lowStockOnly: boolean;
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
            checked={lowStockOnly}
            onChange={(e) => pushParams({ lowStock: e.target.checked ? '1' : null, page: null })}
          />
          Low stock only
        </label>
        {category || lowStockOnly ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => pushParams({ category: null, lowStock: null, page: null })}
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
                  Total
                </th>
                <th scope="col" className="border-b border-border px-4 py-2.5 text-right font-medium text-muted-foreground">
                  Available
                </th>
                <th scope="col" className="border-b border-border px-4 py-2.5 text-right font-medium text-muted-foreground">
                  Reserved
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="h-24 px-4 text-center text-muted-foreground">
                    No inventory matches this filter.
                  </td>
                </tr>
              ) : null}
              {rows.map((r) => (
                <tr
                  key={r.equipmentId}
                  className="h-11 border-b border-border last:border-0 hover:bg-muted/50"
                >
                  <td className="px-4 align-middle font-medium text-foreground">
                    <Link
                      href={`/equipment/${r.equipmentId}`}
                      className="underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                      {r.manufacturer}
                    </Link>
                  </td>
                  <td className="px-4 align-middle">
                    <span className="inline-flex items-center gap-2">
                      {r.model}
                      {r.lowStock ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          Low stock
                        </span>
                      ) : null}
                    </span>
                  </td>
                  <td className="px-4 align-middle text-muted-foreground">{categoryLabel(r.category)}</td>
                  <td className="px-4 text-right align-middle tabular-nums">{r.total}</td>
                  <td className={cn('px-4 text-right align-middle tabular-nums', r.lowStock ? 'font-semibold text-amber-700 dark:text-amber-400' : '')}>
                    {r.available}
                  </td>
                  <td className="px-4 text-right align-middle tabular-nums">{r.reserved}</td>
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
