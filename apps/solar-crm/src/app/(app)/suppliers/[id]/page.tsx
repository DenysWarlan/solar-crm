import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { requireRole, AuthorizationError, can } from '@/lib/rbac';
import { getSupplierDetail, getSupplierActivity } from '@/modules/suppliers/supplier.service';
import { SupplierDetail } from './supplier-detail';

export const metadata: Metadata = {
  title: 'Supplier · Solar Installation CRM',
};

/** Supplier detail with Overview / Purchases / Activity tabs (FR-15). */
export default async function SupplierDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  let actor;
  try {
    actor = await requireRole('suppliers', 'read');
  } catch (err) {
    if (err instanceof AuthorizationError) redirect('/dashboard');
    throw err;
  }

  const { id } = await params;
  const supplier = await getSupplierDetail(id);
  if (!supplier) notFound();

  const activity = await getSupplierActivity(id);

  return (
    <div className="space-y-6">
      <Link
        href="/suppliers"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to suppliers
      </Link>

      <SupplierDetail
        supplier={{
          id: supplier.id,
          name: supplier.name,
          email: supplier.email,
          phone: supplier.phone,
          contactName: supplier.contactName,
          notes: supplier.notes,
          archivedAt: supplier.archivedAt ? supplier.archivedAt.toISOString() : null,
          createdAt: supplier.createdAt.toISOString(),
          purchases: supplier.purchases.map((p) => ({
            id: p.id,
            purchaseDate: p.purchaseDate.toISOString(),
            status: p.status,
            itemCount: p.itemCount,
            total: p.total,
          })),
        }}
        activity={activity.map((e) => ({
          id: e.id,
          action: e.action,
          actorName: e.actorName,
          createdAt: e.createdAt.toISOString(),
        }))}
        canEdit={can(actor.role, 'suppliers', 'update')}
        canDelete={can(actor.role, 'suppliers', 'delete')}
      />
    </div>
  );
}
