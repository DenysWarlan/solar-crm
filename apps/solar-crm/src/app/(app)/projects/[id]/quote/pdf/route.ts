import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import { getProjectDetail } from '@/modules/projects/project.service';
import { getProjectEquipment } from '@/modules/projects/project-equipment.service';
import { getProjectLabor } from '@/modules/projects/project-labor.service';
import { buildQuotePdf } from '@/lib/pdf/quote';

/**
 * Download a client-facing commercial offer (.pdf) for a project (FR-8). Same data
 * and RBAC gate (`projects:read`) as the Excel export at `../quote`, rendered as a
 * printable PDF served as an attachment.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireRole('projects', 'read');
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: 'Not authorized.' }, { status: 403 });
    }
    throw err;
  }

  const { id } = await params;
  const project = await getProjectDetail(id);
  if (!project) {
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }

  const [equipment, labor] = await Promise.all([
    getProjectEquipment(id),
    getProjectLabor(id),
  ]);
  const grandTotal = new Prisma.Decimal(equipment.totalCost).add(labor.totalCost).toFixed(2);

  const bytes = await buildQuotePdf({
    clientName: project.clientName,
    addressLine: project.addressLine,
    capacityKw: project.capacityKw,
    reference: project.id,
    issuedOn: new Date().toISOString().slice(0, 10),
    equipment: equipment.lines.map((l) => ({
      label: `${l.manufacturer} ${l.model}`,
      detail: l.categoryLabel,
      unitPrice: l.unitPrice,
      quantity: l.quantity,
      lineTotal: l.lineTotal,
    })),
    equipmentTotal: equipment.totalCost,
    labor: labor.lines.map((l) => ({
      label: l.description,
      detail: '',
      unitPrice: l.unitPrice,
      quantity: l.quantity,
      lineTotal: l.lineTotal,
    })),
    laborTotal: labor.totalCost,
    grandTotal,
  });

  const slug = project.clientName.replace(/[^\x20-\x7e]/g, '_').replace(/[\/"]/g, '').trim() || 'project';
  const fileName = `offer-${slug}.pdf`;
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Content-Length': String(bytes.length),
    },
  });
}
