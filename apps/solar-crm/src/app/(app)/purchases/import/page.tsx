import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import { ImportWizard } from './import-wizard';

export const metadata: Metadata = {
  title: 'Import purchases · Solar Installation CRM',
};

/**
 * Excel bulk-import wizard, Upload step (FR-19, Story 5.1). RBAC-gated to the
 * purchases-create capability (AD-5) — a role that can't create purchases can't
 * bulk-import them either; unauthorized access redirects to the list.
 */
export default async function ImportPurchasesPage() {
  try {
    await requireRole('purchases', 'create');
  } catch (err) {
    if (err instanceof AuthorizationError) redirect('/purchases');
    throw err;
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          href="/purchases"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to purchases
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Import purchases</h1>
        <p className="text-sm text-muted-foreground">
          Upload a delivery spreadsheet, pick the worksheet, and review the mapped columns
          before importing.
        </p>
      </div>
      <ImportWizard />
    </div>
  );
}
