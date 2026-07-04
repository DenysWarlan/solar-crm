/**
 * Commercial-offer (quote) assembly for a project. Combines the project header,
 * equipment lines, and labor lines into the pure `QuoteData` shape consumed by
 * the Excel/PDF builders. Keeps the money math (Prisma.Decimal) in the module
 * layer so route handlers and pages never import the Prisma client (AD-2).
 */
import { Prisma } from '@prisma/client';
import type { QuoteData } from '@/lib/excel/quote';
import { getProjectDetail } from './project.service';
import { getProjectEquipment } from './project-equipment.service';
import { getProjectLabor } from './project-labor.service';

/** Sum two 2dp money strings and return the total, 2dp. */
export function sumMoney(a: string, b: string): string {
  return new Prisma.Decimal(a).add(b).toFixed(2);
}

/**
 * Build the full commercial-offer payload for a project, or null when the
 * project no longer exists. Equipment/labor unit prices are snapshot values.
 */
export async function getProjectQuote(id: string): Promise<QuoteData | null> {
  const project = await getProjectDetail(id);
  if (!project) return null;

  const [equipment, labor] = await Promise.all([
    getProjectEquipment(id),
    getProjectLabor(id),
  ]);

  return {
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
    grandTotal: sumMoney(equipment.totalCost, labor.totalCost),
  };
}
