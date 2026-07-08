import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import { getEquipmentDetail } from '@/modules/equipment/equipment.service';
import { EquipmentForm } from '../../equipment-form';

export const metadata = { title: 'Edit equipment · Solar Installation CRM' };

/**
 * Edit page (FR-12). The category select is locked when the model carries stock
 * (total+reserved), mirroring the service-side immutability rule so the UI can't
 * offer an edit the Server Action would reject.
 */
export default async function EditEquipmentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  try {
    await requireRole('equipment', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) redirect('/equipment');
    throw err;
  }

  const { id } = await params;
  const equipment = await getEquipmentDetail(id);
  if (!equipment) notFound();

  const stock = equipment.inventory
    ? equipment.inventory.total + equipment.inventory.reserved
    : 0;

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          href={`/equipment/${equipment.id}`}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to model
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">
          Edit {equipment.manufacturer} {equipment.model}
        </h1>
      </div>
      <EquipmentForm
        initial={{
          id: equipment.id,
          manufacturer: equipment.manufacturer,
          model: equipment.model,
          category: equipment.category,
          warrantyMonths: equipment.warrantyMonths,
          price: equipment.price,
          supplierPrice: equipment.supplierPrice,
          specs: equipment.specs,
          categoryLocked: stock > 0,
        }}
      />
    </div>
  );
}
