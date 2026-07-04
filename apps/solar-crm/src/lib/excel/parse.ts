/**
 * Excel parsing for the import wizard (FR-19, AD-7). Pure parse layer — no Prisma,
 * no writes. Enforces the byte cap before the workbook is read (OOM guard), catches
 * password-protected/corrupt files without crashing, lists worksheets, and extracts
 * a chosen sheet into raw typed cells (value + formula flag + merged flag) for the
 * validation layer. Structural rejections (empty / headers-only / missing columns /
 * over row cap) are decided here, before any per-row validation.
 */
import * as XLSX from 'xlsx';
import {
  IMPORT_FIELDS,
  REQUIRED_FIELDS,
  FIELD_LABELS,
  IMPORT_MAX_BYTES,
  IMPORT_MAX_ROWS,
  matchField,
  type ImportField,
} from './columns';

// Byte / row ceilings live in the client-safe columns module (single source of
// truth) and are re-exported here so existing server-side call sites are unchanged.
export { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS };

/** A single extracted cell for one mapped field. */
export interface RawCell {
  /** The underlying value (number, string, boolean, Date) or null when blank. */
  value: unknown;
  /** Formatted text as Excel would display it, when available. */
  text: string | null;
  /** True when the cell is a formula (rejected by validation). */
  isFormula: boolean;
  /** True when the cell participates in a merged range (rejected by validation). */
  isMerged: boolean;
}

/** One extracted data row keyed by logical field. */
export interface RawRow {
  /** 1-based spreadsheet row number (header is row 1). */
  rowNumber: number;
  cells: Record<ImportField, RawCell>;
}

export interface SheetListResult {
  ok: boolean;
  sheets?: string[];
  error?: string;
}

export type ExtractResult =
  | { ok: false; error: string }
  | { ok: true; sheetName: string; rows: RawRow[]; columnMap: Record<ImportField, number> };

/** Enforce the byte cap and read the workbook, mapping parse failures to a message. */
function readWorkbook(buffer: Buffer): { ok: true; wb: XLSX.WorkBook } | { ok: false; error: string } {
  if (buffer.length === 0) return { ok: false, error: 'The file is empty.' };
  if (buffer.length > IMPORT_MAX_BYTES) {
    return { ok: false, error: `File exceeds the ${IMPORT_MAX_BYTES / (1024 * 1024)} MB limit.` };
  }
  try {
    const wb = XLSX.read(buffer, { type: 'buffer', cellFormula: true, cellNF: false, cellDates: true });
    return { ok: true, wb };
  } catch {
    return { ok: false, error: 'Could not read the file — it may be corrupt or password-protected.' };
  }
}

/** List worksheet names for the sheet picker (FR-19). */
export function listSheets(buffer: Buffer): SheetListResult {
  const read = readWorkbook(buffer);
  if (!read.ok) return { ok: false, error: read.error };
  const sheets = read.wb.SheetNames ?? [];
  if (sheets.length === 0) return { ok: false, error: 'The workbook has no worksheets.' };
  return { ok: true, sheets };
}

/** True when a cell address falls inside any merged range. */
function isMergedAddress(merges: XLSX.Range[] | undefined, r: number, c: number): boolean {
  if (!merges) return false;
  for (const m of merges) {
    if (r >= m.s.r && r <= m.e.r && c >= m.s.c && c <= m.e.c) {
      // The top-left anchor holds the value; treat any multi-cell membership as merged.
      if (!(r === m.s.r && c === m.s.c) || m.e.r > m.s.r || m.e.c > m.s.c) return true;
    }
  }
  return false;
}

/**
 * Extract a chosen sheet into raw rows (FR-19). Returns a structural rejection when
 * the sheet is empty, headers-only, missing required columns, or over the row cap;
 * otherwise the raw rows for the validation layer. No values are coerced here.
 */
export function extractSheet(buffer: Buffer, sheetName?: string): ExtractResult {
  const read = readWorkbook(buffer);
  if (!read.ok) return { ok: false, error: read.error };
  const wb = read.wb;

  const names = wb.SheetNames ?? [];
  if (names.length === 0) return { ok: false, error: 'The workbook has no worksheets.' };

  const chosen = sheetName && names.includes(sheetName) ? sheetName : names[0];
  const ws = wb.Sheets[chosen];
  if (!ws || !ws['!ref']) return { ok: false, error: `Worksheet "${chosen}" is empty.` };

  const range = XLSX.utils.decode_range(ws['!ref']);
  const merges = ws['!merges'];

  // Header row = the first row of the used range.
  const headerRow = range.s.r;
  const columnMap: Partial<Record<ImportField, number>> = {};
  let headerCellCount = 0;
  for (let c = range.s.c; c <= range.e.c; c++) {
    const cell = ws[XLSX.utils.encode_cell({ r: headerRow, c })];
    const raw = cell?.v;
    if (raw == null || String(raw).trim() === '') continue;
    headerCellCount++;
    const field = matchField(String(raw));
    if (field && columnMap[field] == null) columnMap[field] = c;
  }

  if (headerCellCount === 0) return { ok: false, error: 'The file has no header row.' };

  const missing = REQUIRED_FIELDS.filter((f) => columnMap[f] == null);
  if (missing.length > 0) {
    const labels = missing.map((f) => FIELD_LABELS[f]).join(', ');
    return { ok: false, error: `Missing required column(s): ${labels}.` };
  }

  const firstDataRow = headerRow + 1;
  const dataRowCount = range.e.r - firstDataRow + 1;
  if (dataRowCount <= 0) {
    return { ok: false, error: 'The file has headers but no data rows.' };
  }
  if (dataRowCount > IMPORT_MAX_ROWS) {
    return { ok: false, error: `The file has ${dataRowCount} rows, over the ${IMPORT_MAX_ROWS}-row limit.` };
  }

  const fullMap = columnMap as Record<ImportField, number>;
  const rows: RawRow[] = [];
  for (let r = firstDataRow; r <= range.e.r; r++) {
    const cells = {} as Record<ImportField, RawCell>;
    let anyValue = false;
    for (const field of IMPORT_FIELDS) {
      const c = fullMap[field];
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      const value = cell?.v ?? null;
      if (value != null && String(value).trim() !== '') anyValue = true;
      cells[field] = {
        value,
        text: cell?.w ?? null,
        isFormula: cell?.f != null,
        isMerged: isMergedAddress(merges, r, c),
      };
    }
    // Skip wholly-blank rows (trailing empties) rather than flag them.
    if (!anyValue) continue;
    rows.push({ rowNumber: r + 1, cells });
  }

  if (rows.length === 0) {
    return { ok: false, error: 'The file has headers but no data rows.' };
  }

  return { ok: true, sheetName: chosen, rows, columnMap: fullMap };
}
