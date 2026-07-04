import { redirect } from 'next/navigation';
import { Package, Plus } from 'lucide-react';
import { requireRole, AuthorizationError, can } from '@/lib/rbac';
import { Button } from '@/components/ui/button';
import { listEquipmentPage } from '@/modules/equipment/equipment.service';
import { EquipmentTable } from './equipment-table';

export const metadata = { title: 'Equipment · Solar Installation CRM' };

/** URL search params drive the server query (FR-11): category, include-archived, page. */
export default async function EquipmentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let actor;
  try {
    actor = await requireRole('equipment', 'read');
  } catch (err) {
    if (err instanceof AuthorizationError) redirect('/dashboard');
    throw err;
  }

  const canCreate = can(actor.role, 'equipment', 'create');
  const sp = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const pageParam = Number.parseInt(first(sp.page) ?? '1', 10);

  const result = await listEquipmentPage({
    category: first(sp.category),
    includeArchived: first(sp.includeArchived) === '1',
    page: Number.isNaN(pageParam) ? 1 : pageParam,
  });

  const anyFilter = Boolean(result.category || result.includeArchived);
  const trulyEmpty = result.total === 0 && !anyFilter;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Equipment</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {result.total} {result.total === 1 ? 'model' : 'models'}
          </p>
        </div>
        {canCreate ? (
          <Button asChild>
            <a href="/equipment/new">
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              New equipment
            </a>
          </Button>
        ) : null}
      </div>

      {trulyEmpty ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-background px-6 py-16 text-center">
          <Package className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <div>
            <p className="font-medium text-foreground">No equipment yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Add an equipment model to start cataloguing and tracking stock.
            </p>
          </div>
        </div>
      ) : (
        <EquipmentTable
          rows={result.rows}
          total={result.total}
          page={result.page}
          pageCount={result.pageCount}
          pageSize={result.pageSize}
          category={result.category}
          includeArchived={result.includeArchived}
        />
      )}
    </div>
  );
}
