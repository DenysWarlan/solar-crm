import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import { EquipmentForm } from '../equipment-form';

export const metadata = { title: 'New equipment · Solar Installation CRM' };

/** Create page (FR-12). RBAC-gated; the form posts to the create Server Action. */
export default async function NewEquipmentPage() {
  try {
    await requireRole('equipment', 'create');
  } catch (err) {
    if (err instanceof AuthorizationError) redirect('/equipment');
    throw err;
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          href="/equipment"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to equipment
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">New equipment</h1>
      </div>
      <EquipmentForm />
    </div>
  );
}
