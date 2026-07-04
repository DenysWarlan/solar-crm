import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Plus, ShoppingCart, Upload } from 'lucide-react';
import { requireRole, AuthorizationError, can } from '@/lib/rbac';
import {
  listPurchases,
  listEquipmentForPurchase,
} from '@/modules/purchases/purchase.service';
import { listSuppliersForPicker } from '@/modules/suppliers/supplier.service';
import { Button } from '@/components/ui/button';
import { PurchaseFormSheet } from './purchase-form-sheet';

export const metadata: Metadata = {
  title: 'Purchases · Solar Installation CRM',
};

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Purchase list (FR-17): supplier, date, item count, computed total, status. */
export default async function PurchasesPage() {
  let actor;
  try {
    actor = await requireRole('purchases', 'read');
  } catch (err) {
    if (err instanceof AuthorizationError) redirect('/dashboard');
    throw err;
  }

  const canCreate = can(actor.role, 'purchases', 'create');

  const [rows, suppliers, equipment] = await Promise.all([
    listPurchases(),
    canCreate ? listSuppliersForPicker() : Promise.resolve([]),
    canCreate ? listEquipmentForPurchase() : Promise.resolve([]),
  ]);

  const importButton = canCreate ? (
    <Button asChild variant="outline">
      <Link href="/purchases/import">
        <Upload className="mr-1.5 h-4 w-4" aria-hidden="true" />
        Import
      </Link>
    </Button>
  ) : null;

  const newButton = canCreate ? (
    <PurchaseFormSheet suppliers={suppliers} equipment={equipment}>
      <Button>
        <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
        New purchase
      </Button>
    </PurchaseFormSheet>
  ) : null;

  const headerActions = canCreate ? (
    <div className="flex items-center gap-2">
      {importButton}
      {newButton}
    </div>
  ) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Purchases</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {rows.length} {rows.length === 1 ? 'purchase' : 'purchases'}
          </p>
        </div>
        {headerActions}
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-background px-6 py-16 text-center">
          <ShoppingCart className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <div>
            <p className="font-medium text-foreground">No purchases yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Record a delivery from a supplier to start tracking incoming stock.
            </p>
          </div>
          {newButton}
        </div>
      ) : (
        <div className="rounded-xl border border-border">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th scope="col" className="px-5 py-2.5 font-medium">Date</th>
                <th scope="col" className="px-5 py-2.5 font-medium">Supplier</th>
                <th scope="col" className="px-5 py-2.5 font-medium">Items</th>
                <th scope="col" className="px-5 py-2.5 font-medium">Total</th>
                <th scope="col" className="px-5 py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className="border-b border-border last:border-0 hover:bg-muted/50">
                  <td className="px-5 py-2.5">
                    <Link
                      href={`/purchases/${p.id}`}
                      className="font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                      {formatDate(p.purchaseDate)}
                    </Link>
                  </td>
                  <td className="px-5 py-2.5">
                    <Link
                      href={`/suppliers/${p.supplierId}`}
                      className="text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                      {p.supplierName}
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
        </div>
      )}
    </div>
  );
}
