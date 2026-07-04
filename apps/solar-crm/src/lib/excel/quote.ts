/**
 * Client-facing commercial offer (quote) generation for a project. Pure builder —
 * no Prisma, no auth; takes already-resolved project/equipment/labor data and
 * emits an .xlsx workbook buffer ready to stream as a download. Reuses the same
 * SheetJS dependency the import feature already ships, so no new package is added.
 */
import * as XLSX from 'xlsx';

/** One priced line (equipment item or labor entry) for the offer. */
export interface QuoteLine {
  /** Primary label — model name or work description. */
  label: string;
  /** Secondary detail — category for equipment; blank for labor. */
  detail: string;
  /** Snapshot unit price, 2 decimals. */
  unitPrice: string;
  quantity: number;
  /** quantity × unit price, 2 decimals. */
  lineTotal: string;
}

export interface QuoteData {
  clientName: string;
  addressLine: string;
  capacityKw: string;
  /** Short human reference (the project id). */
  reference: string;
  /** Issue date, yyyy-mm-dd. */
  issuedOn: string;
  equipment: QuoteLine[];
  equipmentTotal: string;
  labor: QuoteLine[];
  laborTotal: string;
  grandTotal: string;
}

/** Build the commercial-offer workbook and return its bytes as a Buffer. */
export function buildQuoteWorkbook(data: QuoteData): Buffer {
  const rows: (string | number)[][] = [];

  rows.push(['Commercial Offer']);
  rows.push([]);
  rows.push(['Client', data.clientName]);
  rows.push(['Installation address', data.addressLine]);
  rows.push(['System capacity', `${data.capacityKw} kW`]);
  rows.push(['Reference', data.reference]);
  rows.push(['Issued', data.issuedOn]);
  rows.push([]);

  rows.push(['Equipment']);
  rows.push(['Item', 'Category', 'Unit price', 'Qty', 'Line total']);
  if (data.equipment.length === 0) {
    rows.push(['No equipment', '', '', '', '']);
  } else {
    for (const l of data.equipment) {
      rows.push([l.label, l.detail, l.unitPrice, l.quantity, l.lineTotal]);
    }
  }
  rows.push(['', '', '', 'Equipment total', data.equipmentTotal]);
  rows.push([]);

  rows.push(['Labor']);
  rows.push(['Work', '', 'Unit price', 'Qty', 'Line total']);
  if (data.labor.length === 0) {
    rows.push(['No labor', '', '', '', '']);
  } else {
    for (const l of data.labor) {
      rows.push([l.label, l.detail, l.unitPrice, l.quantity, l.lineTotal]);
    }
  }
  rows.push(['', '', '', 'Labor total', data.laborTotal]);
  rows.push([]);

  rows.push(['', '', '', 'Grand total', data.grandTotal]);

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 34 }, { wch: 18 }, { wch: 12 }, { wch: 8 }, { wch: 14 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Offer');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}
