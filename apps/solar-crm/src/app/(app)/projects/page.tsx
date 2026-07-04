import { redirect } from 'next/navigation';
import { FolderKanban, Plus } from 'lucide-react';
import { requireRole, AuthorizationError, can } from '@/lib/rbac';
import { Button } from '@/components/ui/button';
import {
  listProjectsPage,
  listActiveClientsForPicker,
} from '@/modules/projects/project.service';
import { ProjectFormSheet } from './project-form-sheet';
import { ProjectsTable } from './projects-table';

export const metadata = { title: 'Projects · Solar Installation CRM' };

/** URL search params drive the server query (FR-7): status, client, ranges, sort, page. */
export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let actor;
  try {
    actor = await requireRole('projects', 'read');
  } catch (err) {
    if (err instanceof AuthorizationError) redirect('/dashboard');
    throw err;
  }

  const canCreate = can(actor.role, 'projects', 'create');
  const sp = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const pageParam = Number.parseInt(first(sp.page) ?? '1', 10);

  const [result, clients] = await Promise.all([
    listProjectsPage({
      status: first(sp.status),
      clientId: first(sp.clientId),
      installDateFrom: first(sp.installDateFrom),
      installDateTo: first(sp.installDateTo),
      capacityMin: first(sp.capacityMin),
      capacityMax: first(sp.capacityMax),
      sort: first(sp.sort),
      dir: first(sp.dir),
      page: Number.isNaN(pageParam) ? 1 : pageParam,
    }),
    listActiveClientsForPicker(),
  ]);

  const anyFilter = Boolean(
    result.status ||
      result.clientId ||
      first(sp.installDateFrom) ||
      first(sp.installDateTo) ||
      first(sp.capacityMin) ||
      first(sp.capacityMax),
  );
  const trulyEmpty = result.total === 0 && !anyFilter;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {result.total} {result.total === 1 ? 'project' : 'projects'}
          </p>
        </div>
        {canCreate ? (
          <ProjectFormSheet clients={clients}>
            <Button>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              New project
            </Button>
          </ProjectFormSheet>
        ) : null}
      </div>

      {trulyEmpty ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-background px-6 py-16 text-center">
          <FolderKanban className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <div>
            <p className="font-medium text-foreground">No projects yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Start a project from one of your clients and their installation address.
            </p>
          </div>
          {canCreate ? (
            <ProjectFormSheet clients={clients}>
              <Button>
                <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                New project
              </Button>
            </ProjectFormSheet>
          ) : null}
        </div>
      ) : (
        <ProjectsTable
          rows={result.rows}
          total={result.total}
          page={result.page}
          pageCount={result.pageCount}
          pageSize={result.pageSize}
          sort={result.sort}
          dir={result.dir}
          status={result.status}
          clientId={result.clientId}
          clients={clients}
        />
      )}
    </div>
  );
}
