import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Plus, Users } from 'lucide-react';
import { requireRole, AuthorizationError, can } from '@/lib/rbac';
import { listClientsPage } from '@/modules/clients/client.service';
import { Button } from '@/components/ui/button';
import { ClientsTable } from './clients-table';
import { ClientFormSheet } from './client-form-sheet';

export const metadata: Metadata = {
  title: 'Clients · Solar Installation CRM',
};

/** URL search params drive the server query (FR-4): search, sort, page, archived. */
export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Authoritative per-request RBAC (AD-5/AD-11). Every role has clients:read,
  // but the guard is enforced server-side regardless of nav visibility.
  let actor;
  try {
    actor = await requireRole('clients', 'read');
  } catch (err) {
    if (err instanceof AuthorizationError) redirect('/dashboard');
    throw err;
  }

  const canCreate = can(actor.role, 'clients', 'create');
  const canEdit = can(actor.role, 'clients', 'update');

  const sp = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

  const q = first(sp.q)?.trim() ?? '';
  const includeArchived = first(sp.archived) === '1';
  const pageParam = Number.parseInt(first(sp.page) ?? '1', 10);

  const result = await listClientsPage({
    q,
    sort: first(sp.sort),
    dir: first(sp.dir),
    page: Number.isNaN(pageParam) ? 1 : pageParam,
    includeArchived,
  });

  // Guided empty state (UX-DR8): only when there is genuinely nothing to show —
  // not when a search or filter merely returned no rows (the table handles that).
  const trulyEmpty = result.total === 0 && q === '' && !includeArchived;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Clients</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {result.total} {result.total === 1 ? 'client' : 'clients'}
          </p>
        </div>
        {canCreate ? (
          <ClientFormSheet mode="create">
            <Button>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              New client
            </Button>
          </ClientFormSheet>
        ) : null}
      </div>

      {trulyEmpty ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-background px-6 py-16 text-center">
          <Users className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <div>
            <p className="font-medium text-foreground">No clients yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Clients you add will appear here.
            </p>
          </div>
          {canCreate ? (
            <ClientFormSheet mode="create">
              <Button>
                <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                New client
              </Button>
            </ClientFormSheet>
          ) : null}
        </div>
      ) : (
        <ClientsTable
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
