'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Archive, ArchiveRestore, Mail, Pencil, Phone, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SupplierFormSheet, type SupplierFormValues } from '../supplier-form-sheet';
import { unarchiveSupplierAction, deleteOrArchiveSupplierAction } from '../actions';

interface DetailPurchase {
  id: string;
  purchaseDate: string;
  status: 'Draft' | 'Posted';
  itemCount: number;
  total: string;
}

interface DetailSupplier {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  contactName: string | null;
  notes: string | null;
  archivedAt: string | null;
  createdAt: string;
  purchases: DetailPurchase[];
}

interface ActivityItem {
  id: string;
  action: string;
  actorName: string | null;
  createdAt: string;
}

const TABS = ['Overview', 'Purchases', 'Activity'] as const;
type Tab = (typeof TABS)[number];

const ACTION_LABELS: Record<string, string> = {
  'supplier.create': 'Supplier created',
  'supplier.update': 'Supplier updated',
  'supplier.archive': 'Supplier archived',
  'supplier.unarchive': 'Supplier unarchived',
  'supplier.delete': 'Supplier deleted',
};

function formatTimestamp(iso: string): string {
  // Deterministic UTC formatting so server and client render identically
  // (a locale/timezone-dependent format causes a hydration mismatch).
  return new Date(iso).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

function formatDate(iso: string): string {
  return new Date(iso).toISOString().slice(0, 10);
}

/**
 * Supplier detail (FR-15). Overview, Purchases (history) and Activity are backed
 * by real data. An archived supplier still renders — with an "Archived" badge
 * and an Unarchive action — and its purchase history stays reachable (AD-10).
 */
export function SupplierDetail({
  supplier,
  activity,
  canEdit,
  canDelete,
}: {
  supplier: DetailSupplier;
  activity: ActivityItem[];
  canEdit: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('Overview');
  const [isPending, startTransition] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);
  const archived = !!supplier.archivedAt;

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

  const editInitial: SupplierFormValues = {
    id: supplier.id,
    name: supplier.name,
    email: supplier.email ?? '',
    phone: supplier.phone ?? '',
    contactName: supplier.contactName ?? '',
    notes: supplier.notes ?? '',
  };

  function onUnarchive() {
    setActionError(null);
    startTransition(async () => {
      const res = await unarchiveSupplierAction(supplier.id);
      if (!res.ok) setActionError(res.error ?? 'Could not unarchive.');
      else router.refresh();
    });
  }

  function onDeleteOrArchive() {
    if (!window.confirm('Delete this supplier? If it is referenced by purchases it will be archived instead.')) return;
    setActionError(null);
    startTransition(async () => {
      const res = await deleteOrArchiveSupplierAction(supplier.id);
      if (!res.ok) {
        setActionError(res.error ?? 'Could not delete.');
        return;
      }
      if (res.decision?.action === 'delete') router.push('/suppliers');
      else router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{supplier.name}</h1>
            {archived ? (
              <span className="inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
                Archived
              </span>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">Added {formatTimestamp(supplier.createdAt)}</p>
        </div>

        <div className="flex items-center gap-2">
          {canEdit ? (
            <SupplierFormSheet mode="edit" initial={editInitial}>
              <Button variant="outline" size="sm">
                <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Edit
              </Button>
            </SupplierFormSheet>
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
          aria-label="Supplier detail sections"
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
              {t === 'Purchases' ? ` (${supplier.purchases.length})` : ''}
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
                <User className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                {supplier.contactName ?? <span className="text-muted-foreground">No contact name</span>}
              </p>
              <p className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                {supplier.email ?? <span className="text-muted-foreground">No email</span>}
              </p>
              <p className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                {supplier.phone ?? <span className="text-muted-foreground">No phone</span>}
              </p>
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-border p-5">
            <h2 className="text-sm font-semibold text-foreground">Notes</h2>
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">
              {supplier.notes ?? 'No notes.'}
            </p>
          </section>
        </div>
      ) : null}

      {tab === 'Purchases' ? (
        <div className="rounded-xl border border-border">
          {supplier.purchases.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-muted-foreground">
              No purchases from this supplier yet.
            </p>
          ) : (
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th scope="col" className="px-5 py-2.5 font-medium">Date</th>
                  <th scope="col" className="px-5 py-2.5 font-medium">Items</th>
                  <th scope="col" className="px-5 py-2.5 font-medium">Total</th>
                  <th scope="col" className="px-5 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {supplier.purchases.map((p) => (
                  <tr key={p.id} className="border-b border-border last:border-0 hover:bg-muted/50">
                    <td className="px-5 py-2.5">
                      <Link
                        href={`/purchases/${p.id}`}
                        className="font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      >
                        {formatDate(p.purchaseDate)}
                      </Link>
                    </td>
                    <td className="px-5 py-2.5 tabular-nums text-muted-foreground">{p.itemCount}</td>
                    <td className="px-5 py-2.5 tabular-nums">{p.total}</td>
                    <td className="px-5 py-2.5">
                      <span
                        className={
                          'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ' +
                          (p.status === 'Posted'
                            ? 'bg-primary/10 text-foreground'
                            : 'bg-secondary text-secondary-foreground')
                        }
                      >
                        {p.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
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
                  <span className="font-medium text-foreground">{ACTION_LABELS[e.action] ?? e.action}</span>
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
