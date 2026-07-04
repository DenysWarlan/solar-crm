import { redirect } from 'next/navigation';
import { Boxes } from 'lucide-react';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import { listInventoryPage } from '@/modules/inventory/inventory.service';
import { getSettings } from '@/modules/settings/settings.service';
import { InventoryTable } from './inventory-table';

export const metadata = { title: 'Inventory · Solar Installation CRM' };

/** URL search params drive the server query (FR-13): category, low-stock, page. */
export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  try {
    await requireRole('inventory', 'read');
  } catch (err) {
    if (err instanceof AuthorizationError) redirect('/dashboard');
    throw err;
  }

  const sp = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const pageParam = Number.parseInt(first(sp.page) ?? '1', 10);

  const settings = await getSettings();
  const result = await listInventoryPage({
    category: first(sp.category),
    lowStockOnly: first(sp.lowStock) === '1',
    page: Number.isNaN(pageParam) ? 1 : pageParam,
    defaultLowStockThreshold: settings.defaultLowStockThreshold,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Inventory</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Live stock per model — what you can commit and what to reorder.
        </p>
      </div>

      {result.catalogEmpty ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-background px-6 py-16 text-center">
          <Boxes className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <div>
            <p className="font-medium text-foreground">No stock to track yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Add equipment to start tracking stock.</p>
          </div>
        </div>
      ) : (
        <InventoryTable
          rows={result.rows}
          total={result.total}
          page={result.page}
          pageCount={result.pageCount}
          pageSize={result.pageSize}
          category={result.category}
          lowStockOnly={result.lowStockOnly}
        />
      )}
    </div>
  );
}
