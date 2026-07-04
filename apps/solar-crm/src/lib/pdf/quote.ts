/**
 * Client-facing commercial offer (quote) as a PDF. Pure builder — no Prisma, no
 * auth; takes already-resolved project/equipment/labor data and emits PDF bytes
 * ready to stream as a download. Shares the QuoteData shape with the Excel export
 * (`import type` only, so no xlsx code is pulled into this module).
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { PDFDocument, rgb, type PDFFont } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import type { QuoteData, QuoteLine } from '@/lib/excel/quote';

const A4: [number, number] = [595.28, 841.89];
const MARGIN = 48;
const INK = rgb(0.1, 0.1, 0.1);
const MUTED = rgb(0.45, 0.45, 0.45);
const RULE = rgb(0.85, 0.85, 0.85);

// Column x-offsets (from left margin) for the line-item tables.
const COL = { item: 0, category: 250, unit: 360, qty: 440, total: 500 };

// Resolve a bundled font file. process.cwd() is the repo root in `next dev` but
// the app dir in a standalone build, so probe both anchors and use the first hit.
function readFont(file: string): Buffer {
  const candidates = [
    path.join(process.cwd(), 'apps/solar-crm/src/lib/pdf/fonts', file),
    path.join(process.cwd(), 'src/lib/pdf/fonts', file),
  ];
  const found = candidates.find((p) => existsSync(p));
  if (!found) {
    throw new Error(`Quote PDF font not found: ${file} (looked in ${candidates.join(', ')})`);
  }
  return readFileSync(found);
}

/** Build the commercial-offer PDF and return its bytes. */
export async function buildQuotePdf(data: QuoteData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  // DejaVu Sans (public domain) covers Latin + Cyrillic; StandardFonts.Helvetica
  // uses WinAnsi and throws on any Cyrillic glyph (e.g. Russian client names).
  const font = await doc.embedFont(readFont('DejaVuSans.ttf'), { subset: true });
  const bold = await doc.embedFont(readFont('DejaVuSans-Bold.ttf'), { subset: true });

  let page = doc.addPage(A4);
  let y = A4[1] - MARGIN;
  const left = MARGIN;
  const right = A4[0] - MARGIN;

  const ensureSpace = (needed: number) => {
    if (y - needed < MARGIN) {
      page = doc.addPage(A4);
      y = A4[1] - MARGIN;
    }
  };

  const text = (
    value: string,
    x: number,
    opts: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb> } = {},
  ) => {
    page.drawText(value, {
      x,
      y,
      size: opts.size ?? 10,
      font: opts.font ?? font,
      color: opts.color ?? INK,
    });
  };

  // Right-aligned text, for money columns.
  const textRight = (value: string, x: number, opts: { size?: number; font?: PDFFont } = {}) => {
    const size = opts.size ?? 10;
    const f = opts.font ?? font;
    const w = f.widthOfTextAtSize(value, size);
    page.drawText(value, { x: x - w, y, size, font: f, color: INK });
  };

  const rule = () => {
    page.drawLine({ start: { x: left, y: y + 4 }, end: { x: right, y: y + 4 }, thickness: 0.75, color: RULE });
  };

  // Title
  text('Commercial Offer', left, { size: 20, font: bold });
  y -= 30;

  // Header key/value block
  const headerRow = (label: string, value: string) => {
    ensureSpace(16);
    text(label, left, { size: 9, color: MUTED });
    text(value, left + 140, { size: 10 });
    y -= 16;
  };
  headerRow('Client', data.clientName);
  headerRow('Installation address', data.addressLine);
  headerRow('System capacity', `${data.capacityKw} kW`);
  headerRow('Reference', data.reference);
  headerRow('Issued', data.issuedOn);
  y -= 12;

  // A titled line-item table with its own total row.
  const section = (title: string, lines: QuoteLine[], totalLabel: string, totalValue: string, withCategory: boolean) => {
    ensureSpace(48);
    text(title, left, { size: 13, font: bold });
    y -= 18;

    // Column headers
    text('Item', left + COL.item, { size: 8, color: MUTED });
    if (withCategory) text('Category', left + COL.category, { size: 8, color: MUTED });
    textRight('Unit price', left + COL.unit, { size: 8, font });
    textRight('Qty', left + COL.qty, { size: 8, font });
    textRight('Line total', left + COL.total, { size: 8, font });
    y -= 6;
    rule();
    y -= 12;

    if (lines.length === 0) {
      text('None', left, { size: 10, color: MUTED });
      y -= 16;
    } else {
      for (const l of lines) {
        ensureSpace(16);
        text(l.label, left + COL.item, { size: 10 });
        if (withCategory && l.detail) text(l.detail, left + COL.category, { size: 9, color: MUTED });
        textRight(l.unitPrice, left + COL.unit);
        textRight(String(l.quantity), left + COL.qty);
        textRight(l.lineTotal, left + COL.total);
        y -= 16;
      }
    }

    y -= 2;
    rule();
    y -= 14;
    textRight(totalLabel, left + COL.qty, { font: bold });
    textRight(totalValue, left + COL.total, { font: bold });
    y -= 24;
  };

  section('Equipment', data.equipment, 'Equipment total', data.equipmentTotal, true);
  section('Labor', data.labor, 'Labor total', data.laborTotal, false);

  // Grand total band
  ensureSpace(28);
  rule();
  y -= 16;
  textRight('Grand total', left + COL.qty, { size: 12, font: bold });
  textRight(data.grandTotal, left + COL.total, { size: 12, font: bold });

  return doc.save();
}
