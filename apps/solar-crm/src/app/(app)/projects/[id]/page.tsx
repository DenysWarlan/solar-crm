import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, Download } from 'lucide-react';
import { requireRole, AuthorizationError, can } from '@/lib/rbac';
import { cn } from '@/lib/utils';
import {
  getProjectDetail,
  getProjectActivity,
} from '@/modules/projects/project.service';
import {
  availableTransitions,
  isTerminal,
} from '@/modules/projects/project-workflow.service';
import {
  getProjectEquipment,
  listEquipmentPickerOptions,
  canEditEquipmentLines,
} from '@/modules/projects/project-equipment.service';
import {
  getProjectLabor,
  canEditLaborLines,
} from '@/modules/projects/project-labor.service';
import { sumMoney } from '@/modules/projects/project-quote.service';
import {
  getProjectProcurement,
  isProcurementActive,
  INSTALL_STEPS,
} from '@/modules/projects/project-procurement.service';
import {
  listProjectDocuments,
  isWarrantyUnlocked,
} from '@/modules/documents/documents.service';
import { getSettings } from '@/modules/settings/settings.service';
import { statusLabel } from '../status-label';
import { StatusStepper } from './status-stepper';
import { ProjectEquipmentManager } from './equipment-manager';
import { ClampCalculator } from './clamp-calculator';
import { ProjectLaborManager } from './labor-manager';
import { ProjectDocumentsManager } from './documents-manager';
import { ProjectInstallationManager } from './installation-manager';

export const metadata = { title: 'Project · Solar Installation CRM' };

const ACTION_LABELS: Record<string, string> = {
  'project.create': 'Project created',
  'project.status_change': 'Status changed',
  'project.equipment_add': 'Equipment added',
  'project.equipment_remove': 'Equipment removed',
  'project.labor_add': 'Labor added',
  'project.labor_remove': 'Labor removed',
  'project.labor_calculate': 'Labor calculated',
  'project.equipment_set_quantity': 'Equipment quantity set',
  'project.stock_reserved': 'Stock reserved',
  'project.install_step': 'Installation step updated',
};

const TABS = ['overview', 'equipment', 'labor', 'installation', 'documents', 'notes', 'activity'] as const;
type Tab = (typeof TABS)[number];
const TAB_LABELS: Record<Tab, string> = {
  overview: 'Overview',
  equipment: 'Equipment',
  labor: 'Labor',
  installation: 'Installation',
  documents: 'Documents',
  notes: 'Notes',
  activity: 'Activity',
};

function formatTimestamp(value: Date | string): string {
  return new Date(value).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  let actor;
  try {
    actor = await requireRole('projects', 'read');
  } catch (err) {
    if (err instanceof AuthorizationError) redirect('/dashboard');
    throw err;
  }

  const { id } = await params;
  const project = await getProjectDetail(id);
  if (!project) notFound();

  const { tab: tabParam } = await searchParams;
  const tab: Tab = (TABS as readonly string[]).includes(tabParam ?? '') ? (tabParam as Tab) : 'overview';

  const canUpdate = can(actor.role, 'projects', 'update');
  const transitions = availableTransitions(project.status);
  const terminal = isTerminal(project.status);

  const activity = tab === 'activity' ? await getProjectActivity(id) : [];
  const equipment = tab === 'equipment' ? await getProjectEquipment(id) : null;
  const pickerOptions = tab === 'equipment' ? await listEquipmentPickerOptions() : [];
  const canEditEquipment = canUpdate && canEditEquipmentLines(project.status);

  const labor = tab === 'labor' ? await getProjectLabor(id) : null;
  const canEditLabor = canUpdate && canEditLaborLines(project.status);
  const laborSettings = tab === 'labor' ? await getSettings() : null;

  // Overview price summary: equipment + labor snapshot totals and their sum.
  const costSummary =
    tab === 'overview'
      ? await Promise.all([getProjectEquipment(id), getProjectLabor(id)]).then(([eq, lab]) => ({
          equipment: eq.totalCost,
          labor: lab.totalCost,
          total: sumMoney(eq.totalCost, lab.totalCost),
        }))
      : null;

  const procurement = tab === 'installation' ? await getProjectProcurement(id) : null;

  const documents = tab === 'documents' ? await listProjectDocuments(id) : [];
  const canUploadDocs = can(actor.role, 'documents', 'create');
  const canDeleteDocs = can(actor.role, 'documents', 'delete');

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Link
          href="/projects"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to projects
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{project.clientName}</h1>
          <span
            className={cn(
              'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
              terminal
                ? 'border-border bg-muted text-muted-foreground'
                : 'border-primary/40 bg-primary/10 text-foreground',
            )}
          >
            {statusLabel(project.status)}
            {terminal ? ' · terminal' : ''}
          </span>
        </div>
      </div>

      <nav className="flex flex-wrap gap-1 border-b border-border" aria-label="Project sections">
        {TABS.map((t) => {
          const active = t === tab;
          return (
            <Link
              key={t}
              href={t === 'overview' ? `/projects/${id}` : `/projects/${id}?tab=${t}`}
              aria-current={active ? 'page' : undefined}
              className={cn(
                '-mb-px border-b-2 px-3 py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active
                  ? 'border-primary text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {TAB_LABELS[t]}
            </Link>
          );
        })}
      </nav>

      {tab === 'overview' ? (
        <>
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-foreground">Overview</h2>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-muted-foreground">Client</dt>
                <dd className="mt-1">
                  <Link
                    href={`/clients/${project.clientId}`}
                    className="text-sm font-medium text-foreground underline-offset-4 hover:underline"
                  >
                    {project.clientName}
                  </Link>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted-foreground">Installation address</dt>
                <dd className="mt-1 text-sm text-foreground">{project.addressLine}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted-foreground">Capacity</dt>
                <dd className="mt-1 text-sm tabular-nums text-foreground">{project.capacityKw} kW</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted-foreground">Install date</dt>
                <dd className="mt-1 text-sm tabular-nums text-foreground">
                  {project.installDate
                    ? new Date(project.installDate).toISOString().slice(0, 10) +
                      (project.installEndDate
                        ? ` → ${new Date(project.installEndDate).toISOString().slice(0, 10)}`
                        : '')
                    : 'Not scheduled'}
                </dd>
              </div>
            </dl>
          </section>

          {costSummary ? (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-foreground">Price summary</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`/projects/${id}/quote`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Offer (Excel)
                  </a>
                  <a
                    href={`/projects/${id}/quote/pdf`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Offer (PDF)
                  </a>
                </div>
              </div>
              <dl className="max-w-sm space-y-2 rounded-lg border border-border p-4">
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-sm text-muted-foreground">Equipment</dt>
                  <dd className="text-sm tabular-nums text-foreground">{costSummary.equipment}</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-sm text-muted-foreground">Labor</dt>
                  <dd className="text-sm tabular-nums text-foreground">{costSummary.labor}</dd>
                </div>
                <div className="flex items-center justify-between gap-4 border-t border-border pt-2">
                  <dt className="text-sm font-medium text-foreground">Total</dt>
                  <dd className="text-base font-semibold tabular-nums text-foreground">{costSummary.total}</dd>
                </div>
              </dl>
            </section>
          ) : null}

          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-foreground">Status</h2>
            <StatusStepper
              projectId={project.id}
              status={project.status}
              transitions={transitions}
              canUpdate={canUpdate}
            />
          </section>
        </>
      ) : null}

      {tab === 'equipment' && equipment ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Equipment</h2>
          {canEditEquipment ? (
            <ClampCalculator projectId={project.id} options={pickerOptions} />
          ) : null}
          <ProjectEquipmentManager
            projectId={project.id}
            lines={equipment.lines}
            totalCost={equipment.totalCost}
            options={pickerOptions}
            canEdit={canEditEquipment}
          />
        </section>
      ) : null}

      {tab === 'labor' && labor ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Labor</h2>
          <ProjectLaborManager
            projectId={project.id}
            lines={labor.lines}
            totalCost={labor.totalCost}
            canEdit={canEditLabor}
            capacityKw={project.capacityKw}
            defaultPricePerKw={laborSettings?.laborPricePerKw ?? '0.00'}
          />
        </section>
      ) : null}

      {tab === 'installation' && procurement ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Installation</h2>
          <ProjectInstallationManager
            projectId={project.id}
            procurement={procurement}
            steps={INSTALL_STEPS}
            doneSteps={project.installSteps}
            canUpdate={canUpdate}
            procurementActive={isProcurementActive(project.status)}
          />
        </section>
      ) : null}

      {tab === 'documents' ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Documents</h2>
          <ProjectDocumentsManager
            projectId={project.id}
            documents={documents}
            warrantyUnlocked={isWarrantyUnlocked(project.status)}
            canUpload={canUploadDocs}
            canDelete={canDeleteDocs}
          />
        </section>
      ) : null}

      {tab === 'notes' ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Notes</h2>
          <p className="text-sm text-muted-foreground">Project notes arrive in a later story.</p>
        </section>
      ) : null}

      {tab === 'activity' ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Activity</h2>
          {activity.length === 0 ? (
            <p className="text-sm text-muted-foreground">No activity yet.</p>
          ) : (
            <ol className="space-y-2">
              {activity.map((entry) => (
                <li key={entry.id} className="flex items-baseline justify-between gap-4 border-b border-border pb-2 text-sm last:border-0">
                  <span className="text-foreground">
                    {ACTION_LABELS[entry.action] ?? entry.action}
                    {entry.action === 'project.status_change' && entry.detail && typeof entry.detail === 'object' && 'to' in entry.detail
                      ? `: ${statusLabel(String((entry.detail as Record<string, unknown>).to))}`
                      : ''}
                    <span className="ml-2 text-muted-foreground">by {entry.actorName ?? 'System'}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {formatTimestamp(entry.createdAt)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      ) : null}
    </div>
  );
}
