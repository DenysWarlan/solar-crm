'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Archive, ArchiveRestore, Mail, MapPin, Pencil, Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ClientFormSheet, type ClientFormValues } from '../client-form-sheet';
import { unarchiveClientAction, deleteOrArchiveClientAction } from '../actions';

interface DetailAddress {
  id: string;
  label: string | null;
  line1: string;
  line2: string | null;
  city: string;
  region: string | null;
  postalCode: string | null;
  country: string | null;
}

interface DetailClient {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  archivedAt: string | null;
  createdAt: string;
  addresses: DetailAddress[];
}

interface ActivityItem {
  id: string;
  action: string;
  actorName: string | null;
  createdAt: string;
}

const TABS = ['Overview', 'Projects', 'Notes', 'Activity'] as const;
type Tab = (typeof TABS)[number];

/** Map audit action codes to human labels for the Activity tab. */
const ACTION_LABELS: Record<string, string> = {
  'client.create': 'Client created',
  'client.update': 'Client updated',
  'client.archive': 'Client archived',
  'client.unarchive': 'Client unarchived',
  'client.delete': 'Client deleted',
};

function formatTimestamp(iso: string): string {
  // Deterministic UTC formatting so server and client render identically
  // (a locale/timezone-dependent format causes a hydration mismatch).
  return new Date(iso).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

function addressLines(a: DetailAddress): string {
  return [a.line1, a.line2, [a.city, a.region, a.postalCode].filter(Boolean).join(', '), a.country]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Client detail (FR-6, UX-DR4). Overview and Activity are backed by real data;
 * Projects and Notes are guided empty states until their epics land. An archived
 * client still renders — with an "Archived" badge and an Unarchive action — and
 * its (future) projects stay reachable (AD-10).
 */
export function ClientDetail({
  client,
  activity,
  canEdit,
  canDelete,
}: {
  client: DetailClient;
  activity: ActivityItem[];
  canEdit: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('Overview');
  const [isPending, startTransition] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);
  const archived = !!client.archivedAt;

  // WAI-ARIA tabs keyboard support: arrow keys move (and activate) the tab,
  // Home/End jump to the ends, and focus follows selection (roving tabindex).
  function onTabKeyDown(e: React.KeyboardEvent<HTMLElement>) {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const idx = TABS.indexOf(tab);
    const next =
      e.key === 'ArrowRight'
        ? (idx + 1) % TABS.length
        : e.key === 'ArrowLeft'
          ? (idx - 1 + TABS.length) % TABS.length
          : e.key === 'Home'
            ? 0
            : TABS.length - 1;
    setTab(TABS[next]);
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }

  const editInitial: ClientFormValues = {
    id: client.id,
    name: client.name,
    email: client.email ?? '',
    phone: client.phone ?? '',
    addresses: client.addresses.map((a) => ({
      id: a.id,
      label: a.label ?? '',
      line1: a.line1,
      line2: a.line2 ?? '',
      city: a.city,
      region: a.region ?? '',
      postalCode: a.postalCode ?? '',
      country: a.country ?? '',
    })),
  };

  function onUnarchive() {
    setActionError(null);
    startTransition(async () => {
      const res = await unarchiveClientAction(client.id);
      if (!res.ok) setActionError(res.error ?? 'Could not unarchive.');
      else router.refresh();
    });
  }

  function onDeleteOrArchive() {
    if (!window.confirm('Delete this client? If it is referenced elsewhere it will be archived instead.')) return;
    setActionError(null);
    startTransition(async () => {
      const res = await deleteOrArchiveClientAction(client.id);
      if (!res.ok) {
        setActionError(res.error ?? 'Could not delete.');
        return;
      }
      if (res.decision?.action === 'delete') router.push('/clients');
      else router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{client.name}</h1>
            {archived ? (
              <span className="inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
                Archived
              </span>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">
            Added {formatTimestamp(client.createdAt)}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canEdit ? (
            <ClientFormSheet mode="edit" initial={editInitial}>
              <Button variant="outline" size="sm">
                <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Edit
              </Button>
            </ClientFormSheet>
          ) : null}
          {archived && canEdit ? (
            <Button variant="outline" size="sm" onClick={onUnarchive} disabled={isPending}>
              <ArchiveRestore className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Unarchive
            </Button>
          ) : null}
          {!archived && canDelete ? (
            <Button variant="outline" size="sm" onClick={onDeleteOrArchive} disabled={isPending}>
              <Archive className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Delete
            </Button>
          ) : null}
        </div>
      </div>

      {actionError ? (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {actionError}
        </p>
      ) : null}

      <div className="border-b border-border">
        <nav
          className="-mb-px flex gap-4"
          role="tablist"
          aria-label="Client detail sections"
          onKeyDown={onTabKeyDown}
        >
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              tabIndex={tab === t ? 0 : -1}
              onClick={() => setTab(t)}
              className={
                'border-b-2 px-1 py-2.5 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ' +
                (tab === t
                  ? 'border-primary text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground')
              }
            >
              {t}
            </button>
          ))}
        </nav>
      </div>

      {tab === 'Overview' ? (
        <div className="grid gap-6 md:grid-cols-2">
          <section className="space-y-3 rounded-xl border border-border p-5">
            <h2 className="text-sm font-semibold text-foreground">Contact</h2>
            <div className="space-y-2 text-sm">
              <p className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                {client.email ?? <span className="text-muted-foreground">No email</span>}
              </p>
              <p className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                {client.phone ?? <span className="text-muted-foreground">No phone</span>}
              </p>
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-border p-5">
            <h2 className="text-sm font-semibold text-foreground">
              Installation addresses ({client.addresses.length})
            </h2>
            <ul className="space-y-2 text-sm">
              {client.addresses.map((a) => (
                <li key={a.id} className="flex gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span>
                    {a.label ? <span className="font-medium text-foreground">{a.label}: </span> : null}
                    <span className="text-muted-foreground">{addressLines(a)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}

      {tab === 'Projects' ? (
        <div className="rounded-xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Projects for this client will appear here (Epic 2).
        </div>
      ) : null}

      {tab === 'Notes' ? (
        <div className="rounded-xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Notes for this client will appear here.
        </div>
      ) : null}

      {tab === 'Activity' ? (
        <div className="rounded-xl border border-border">
          {activity.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-muted-foreground">No activity yet.</p>
          ) : (
            <ol className="divide-y divide-border">
              {activity.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
                  <span className="font-medium text-foreground">
                    {ACTION_LABELS[e.action] ?? e.action}
                  </span>
                  <span className="text-right text-muted-foreground">
                    {e.actorName ?? 'System'} · <time dateTime={e.createdAt}>{formatTimestamp(e.createdAt)}</time>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      ) : null}
    </div>
  );
}
