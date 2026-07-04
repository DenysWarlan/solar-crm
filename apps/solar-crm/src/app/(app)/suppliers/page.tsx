import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Plus, Truck } from 'lucide-react';
import { requireRole, AuthorizationError, can } from '@/lib/rbac';
import { listSuppliersPage } from '@/modules/suppliers/supplier.service';
import { Button } from '@/components/ui/button';
import { SuppliersTable } from './suppliers-table';
import { SupplierFormSheet } from './supplier-form-sheet';

export const metadata: Metadata = {
  title: 'Suppliers · Solar Installation CRM',
};

/** URL search params drive the server query (FR-15): search, sort, page, archived. */
export default async function SuppliersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let actor;
  try {
    actor = await requireRole('suppliers', 'read');
  } catch (err) {
    if (err instanceof AuthorizationError) redirect('/dashboard');
    throw err;
  }

  const canCreate = can(actor.role, 'suppliers', 'create');
  const canEdit = can(actor.role, 'suppliers', 'update');

  const sp = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

  const q = first(sp.q)?.trim() ?? '';
  const includeArchived = first(sp.archived) === '1';
  const pageParam = Number.parseInt(first(sp.page) ?? '1', 10);

  const result = await listSuppliersPage({
    q,
    sort: first(sp.sort),
    dir: first(sp.dir),
    page: Number.isNaN(pageParam) ? 1 : pageParam,
    includeArchived,
  });

  const trulyEmpty = result.total === 0 && q === '' && !includeArchived;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Suppliers</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {result.total} {result.total === 1 ? 'supplier' : 'suppliers'}
          </p>
        </div>
        {canCreate ? (
          <SupplierFormSheet mode="create">
            <Button>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              New supplier
            </Button>
          </SupplierFormSheet>
        ) : null}
      </div>

      {trulyEmpty ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-background px-6 py-16 text-center">
          <Truck className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <div>
            <p className="font-medium text-foreground">No suppliers yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Suppliers you add will appear here and can be selected on purchases.
            </p>
          </div>
          {canCreate ? (
            <SupplierFormSheet mode="create">
              <Button>
                <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                New supplier
              </Button>
            </SupplierFormSheet>
          ) : null}
        </div>
      ) : (
        <SuppliersTable
          rows={result.rows}
          total={result.total}
          page={result.page}
          pageCount={result.pageCount}
          pageSize={result.pageSize}
          sort={result.sort}
          dir={result.dir}
          q={q}
          includeArchived={includeArchived}
          canEdit={canEdit}
        />
      )}
    </div>
  );
}
