import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { requireRole, AuthorizationError, can } from '@/lib/rbac';
import { getClientDetail, getClientActivity } from '@/modules/clients/client.service';
import { ClientDetail } from './client-detail';

export const metadata: Metadata = {
  title: 'Client · Solar Installation CRM',
};

/** Client detail with Overview / Projects / Notes / Activity tabs (FR-6, UX-DR4). */
export default async function ClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  let actor;
  try {
    actor = await requireRole('clients', 'read');
  } catch (err) {
    if (err instanceof AuthorizationError) redirect('/dashboard');
    throw err;
  }

  const { id } = await params;
  const client = await getClientDetail(id);
  if (!client) notFound();

  const activity = await getClientActivity(id);

  return (
    <div className="space-y-6">
      <Link
        href="/clients"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to clients
      </Link>

      <ClientDetail
        client={{
          id: client.id,
          name: client.name,
          email: client.email,
          phone: client.phone,
          archivedAt: client.archivedAt ? client.archivedAt.toISOString() : null,
          createdAt: client.createdAt.toISOString(),
          addresses: client.addresses.map((a) => ({
            id: a.id,
            label: a.label,
            line1: a.line1,
            line2: a.line2,
            city: a.city,
            region: a.region,
            postalCode: a.postalCode,
            country: a.country,
          })),
        }}
        activity={activity.map((e) => ({
          id: e.id,
          action: e.action,
          actorName: e.actorName,
          createdAt: e.createdAt.toISOString(),
        }))}
        canEdit={can(actor.role, 'clients', 'update')}
        canDelete={can(actor.role, 'clients', 'delete')}
      />
    </div>
  );
}
