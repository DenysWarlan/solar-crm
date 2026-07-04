import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { requireRole, AuthorizationError, can } from '@/lib/rbac';
import { getPurchaseDetail } from '@/modules/purchases/purchase.service';
import { PostPurchaseButton } from '../post-purchase-button';

export const metadata: Metadata = {
  title: 'Purchase · Solar Installation CRM',
};

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function formatTimestamp(d: Date): string {
  // Deterministic UTC formatting so server and client render identically
  // (a locale/timezone-dependent format causes a hydration mismatch).
  return d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

/** Purchase detail (FR-17): supplier, date, status, line items with snapshot prices and total. */
export default async function PurchaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  let actor;
  try {
    actor = await requireRole('purchases', 'read');
  } catch (err) {
    if (err instanceof AuthorizationError) redirect('/dashboard');
    throw err;
  }

  const { id } = await params;
  const purchase = await getPurchaseDetail(id);
  if (!purchase) notFound();

  const canPost = purchase.status === 'Draft' && can(actor.role, 'purchases', 'update');

  return (
    <div className="space-y-6">
      <Link
        href="/purchases"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to purchases
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">
              Purchase · {formatDate(purchase.purchaseDate)}
            </h1>
            <span
              className={
                'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ' +
                (purchase.status === 'Posted'
                  ? 'bg-primary/10 text-foreground'
                  : 'bg-secondary text-secondary-foreground')
              }
            >
              {purchase.status}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            Recorded {formatTimestamp(purchase.createdAt)}
            {purchase.postedAt ? ` · Posted ${formatTimestamp(purchase.postedAt)}` : ''}
          </p>
        </div>
        {canPost ? <PostPurchaseButton purchaseId={purchase.id} /> : null}
      </div>

      <section className="grid gap-6 md:grid-cols-2">
        <div className="space-y-1.5 rounded-xl border border-border p-5">
          <h2 className="text-sm font-semibold text-foreground">Supplier</h2>
          <p className="text-sm">
            <Link
              href={`/suppliers/${purchase.supplierId}`}
              className="font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {purchase.supplierName}
            </Link>
            {purchase.supplierArchivedAt ? (
              <span className="ml-2 inline-flex items-center rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                Archived
              </span>
            ) : null}
          </p>
        </div>
        <div className="space-y-1.5 rounded-xl border border-border p-5">
          <h2 className="text-sm font-semibold text-foreground">Total</h2>
          <p className="text-2xl font-semibold tabular-nums">{purchase.total}</p>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">Items</h2>
        <div className="rounded-xl border border-border">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th scope="col" className="px-5 py-2.5 font-medium">Equipment</th>
                <th scope="col" className="px-5 py-2.5 font-medium">Category</th>
                <th scope="col" className="px-5 py-2.5 font-medium text-right">Quantity</th>
                <th scope="col" className="px-5 py-2.5 font-medium text-right">Unit price</th>
                <th scope="col" className="px-5 py-2.5 font-medium text-right">Line total</th>
              </tr>
            </thead>
            <tbody>
              {purchase.items.map((it) => (
                <tr key={it.id} className="border-b border-border last:border-0">
                  <td className="px-5 py-2.5 font-medium text-foreground">
                    {it.manufacturer} {it.model}
                  </td>
                  <td className="px-5 py-2.5 text-muted-foreground">{it.categoryLabel}</td>
                  <td className="px-5 py-2.5 text-right tabular-nums">{it.quantity}</td>
                  <td className="px-5 py-2.5 text-right tabular-nums">{it.unitPrice}</td>
                  <td className="px-5 py-2.5 text-right tabular-nums font-medium">{it.lineTotal}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-border">
                <td colSpan={4} className="px-5 py-2.5 text-right font-medium text-muted-foreground">
                  Total
                </td>
                <td className="px-5 py-2.5 text-right font-semibold tabular-nums">{purchase.total}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}
