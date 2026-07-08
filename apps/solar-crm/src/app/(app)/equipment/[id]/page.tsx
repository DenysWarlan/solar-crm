import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { requireRole, AuthorizationError, can } from '@/lib/rbac';
import { cn } from '@/lib/utils';
import { getEquipmentDetail, categoryLabel } from '@/modules/equipment/equipment.service';
import { EquipmentActions } from './equipment-actions';
import { StockCorrection } from './stock-correction';

export const metadata = { title: 'Equipment · Solar Installation CRM' };

export default async function EquipmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  let actor;
  try {
    actor = await requireRole('equipment', 'read');
  } catch (err) {
    if (err instanceof AuthorizationError) redirect('/dashboard');
    throw err;
  }

  const { id } = await params;
  const equipment = await getEquipmentDetail(id);
  if (!equipment) notFound();

  const archived = equipment.archivedAt !== null;
  const canEdit = can(actor.role, 'equipment', 'update');
  const canDelete = can(actor.role, 'equipment', 'delete');
  const canCorrect = can(actor.role, 'inventory', 'update');
  const specEntries = Object.entries(equipment.specs);

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Link
          href="/equipment"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to equipment
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">
              {equipment.manufacturer} {equipment.model}
            </h1>
            <span
              className={cn(
                'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
                archived
                  ? 'border-border bg-muted text-muted-foreground'
                  : 'border-primary/40 bg-primary/10 text-foreground',
              )}
            >
              {categoryLabel(equipment.category)}
              {archived ? ' · archived' : ''}
            </span>
          </div>
          {canEdit || canDelete ? (
            <EquipmentActions
              id={equipment.id}
              archived={archived}
              canEdit={canEdit}
              canDelete={canDelete}
            />
          ) : null}
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">Overview</h2>
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Client price</dt>
            <dd className="mt-1 text-sm tabular-nums text-foreground">{equipment.price}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Supplier price</dt>
            <dd className="mt-1 text-sm tabular-nums text-foreground">
              {equipment.supplierPrice ?? '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Margin</dt>
            <dd className="mt-1 text-sm tabular-nums text-foreground">{equipment.margin ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Warranty</dt>
            <dd className="mt-1 text-sm text-foreground">
              {equipment.warrantyMonths != null ? `${equipment.warrantyMonths} months` : '—'}
            </dd>
          </div>
        </dl>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">Specifications</h2>
        {specEntries.length === 0 ? (
          <p className="text-sm text-muted-foreground">No specifications recorded.</p>
        ) : (
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {specEntries.map(([key, value]) => (
              <div key={key}>
                <dt className="text-xs font-medium text-muted-foreground">{categoryLabel(key)}</dt>
                <dd className="mt-1 text-sm text-foreground">{String(value)}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">Stock</h2>
          {equipment.inventory && canCorrect && !archived ? (
            <StockCorrection
              equipmentId={equipment.id}
              currentTotal={equipment.inventory.total}
              reserved={equipment.inventory.reserved}
            />
          ) : null}
        </div>
        {equipment.inventory ? (
          <dl className="grid grid-cols-3 gap-4">
            <div>
              <dt className="text-xs font-medium text-muted-foreground">Total</dt>
              <dd className="mt-1 text-sm tabular-nums text-foreground">{equipment.inventory.total}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground">Available</dt>
              <dd className="mt-1 text-sm tabular-nums text-foreground">{equipment.inventory.available}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground">Reserved</dt>
              <dd className="mt-1 text-sm tabular-nums text-foreground">{equipment.inventory.reserved}</dd>
            </div>
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">No inventory item.</p>
        )}
      </section>
    </div>
  );
}
