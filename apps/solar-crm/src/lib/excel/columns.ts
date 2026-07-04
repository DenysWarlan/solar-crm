/**
 * Excel import column contract (FR-19, FR-20, AD-7). A delivery sheet maps to six
 * logical fields; headers are matched case- and separator-insensitively against a
 * small alias set so real-world spreadsheets ("Qty", "Unit Price", "SKU") line up
 * without hand-editing. Kept Prisma-free — this module is pure parsing metadata.
 */

/** Logical import fields, in display order. */
export const IMPORT_FIELDS = [
  'supplier',
  'manufacturer',
  'model',
  'category',
  'quantity',
  'unitPrice',
] as const;

export type ImportField = (typeof IMPORT_FIELDS)[number];

/** Every field is required for a valid delivery row. */
export const REQUIRED_FIELDS: readonly ImportField[] = IMPORT_FIELDS;

/** Human labels for the preview header and error messages. */
export const FIELD_LABELS: Record<ImportField, string> = {
  supplier: 'Supplier',
  manufacturer: 'Manufacturer',
  model: 'Model',
  category: 'Category',
  quantity: 'Quantity',
  unitPrice: 'Unit price',
};

/** Header aliases, pre-normalized (lowercased, non-alphanumerics stripped). */
const FIELD_ALIASES: Record<ImportField, readonly string[]> = {
  supplier: ['supplier', 'suppliername', 'vendor'],
  manufacturer: ['manufacturer', 'brand', 'make'],
  model: ['model', 'modelname', 'sku'],
  category: ['category', 'type'],
  quantity: ['quantity', 'qty', 'count'],
  unitPrice: ['unitprice', 'price', 'unitcost', 'cost'],
};

/** Normalize a header cell for alias matching. */
export function normalizeHeader(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Resolve a raw header string to a logical field, or null if unrecognized. */
export function matchField(rawHeader: string): ImportField | null {
  const norm = normalizeHeader(rawHeader);
  if (!norm) return null;
  for (const field of IMPORT_FIELDS) {
    if (FIELD_ALIASES[field].includes(norm)) return field;
  }
  return null;
}
