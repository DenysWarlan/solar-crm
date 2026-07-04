/**
 * Excel bulk-import domain service (FR-19, FR-20, FR-21, AD-7). Orchestrates the
 * pure parse layer (`src/lib/excel`) and — from Story 5.2 — DB-backed validation,
 * and — Story 5.3 — the atomic ordered apply. Only `src/modules/*` may touch Prisma
 * (AD-2). Story 5.1 owns upload, sheet selection, and early structural rejection.
 * Story 5.2 (this) adds per-row validation with a row-referenced error report:
 * malformed/locale numbers, unknown categories, formula/merged cells, unknown
 * suppliers, new-vs-existing model resolution, and duplicate handling (in-file
 * resolved before DB, chosen policy applied with a single terminal outcome per row).
 */
import { Prisma, type EquipmentCategory } from '@prisma/client';
import { prisma } from '@/lib/db';
import { extractSheet, listSheets, type RawRow, type RawCell } from '@/lib/excel/parse';
import { IMPORT_FIELDS, FIELD_LABELS, type ImportField } from '@/lib/excel/columns';
import { parseLocaleNumber } from '@/lib/excel/number';
import { EQUIPMENT_CATEGORIES, type EquipmentCategoryValue } from '@/lib/schemas';
import { receiveTx } from '@/modules/inventory/inventory.service';
import { recordActivity } from '@/modules/activity/activity.service';

export type DuplicatePolicy = 'skip' | 'new';

export interface ImportPreviewRow {
  rowNumber: number;
  /** Display text per field, as Excel would render it. */
  values: Record<ImportField, string>;
}

export interface ImportPreview {
  /** False when the whole file is rejected up front (structural). */
  ok: boolean;
  /** Structural rejection reason (empty / headers-only / missing columns / caps / corrupt). */
  error?: string;
  /** Worksheet names for the sheet picker. */
  sheets: string[];
  /** The sheet the preview reflects (defaults to the first). */
  sheetName?: string;
  rows: ImportPreviewRow[];
  duplicatePolicy: DuplicatePolicy;
}

function cellText(row: RawRow, field: ImportField): string {
  const cell = row.cells[field];
  if (cell.text != null) return cell.text;
  if (cell.value == null) return '';
  return String(cell.value);
}

function toPreviewRow(row: RawRow): ImportPreviewRow {
  const values = {} as Record<ImportField, string>;
  for (const field of IMPORT_FIELDS) values[field] = cellText(row, field);
  return { rowNumber: row.rowNumber, values };
}

export interface PreviewInput {
  buffer: Buffer;
  sheetName?: string;
  duplicatePolicy: DuplicatePolicy;
}

/**
 * Parse an uploaded workbook into a column-mapped preview (FR-19). Lists the
 * worksheets, extracts the chosen (or first) sheet, and surfaces any structural
 * rejection before any row is shown. The duplicate policy is captured here and
 * applied by validation (Story 5.2).
 */
export function previewImport(input: PreviewInput): ImportPreview {
  const sheetList = listSheets(input.buffer);
  if (!sheetList.ok) {
    return { ok: false, error: sheetList.error, sheets: [], rows: [], duplicatePolicy: input.duplicatePolicy };
  }
  const sheets = sheetList.sheets ?? [];

  const extracted = extractSheet(input.buffer, input.sheetName);
  if (!extracted.ok) {
    const chosen = input.sheetName && sheets.includes(input.sheetName) ? input.sheetName : sheets[0];
    return {
      ok: false,
      error: extracted.error,
      sheets,
      sheetName: chosen,
      rows: [],
      duplicatePolicy: input.duplicatePolicy,
    };
  }

  return {
    ok: true,
    sheets,
    sheetName: extracted.sheetName,
    rows: extracted.rows.map(toPreviewRow),
    duplicatePolicy: input.duplicatePolicy,
  };
}

// ── Story 5.2: validation & row-referenced error report ────────────────────

/** Terminal outcome for one data row — exactly one, so a row is never both skipped and imported. */
export type RowOutcome = 'import' | 'skip' | 'error';

/** A row-referenced problem: the offending field (or the row) plus a message. */
export interface RowReason {
  field: ImportField | 'row';
  message: string;
}

/** Fully-resolved, apply-ready shape for a row that will be imported (Story 5.3). */
export interface ResolvedRow {
  supplierId: string;
  supplierName: string;
  manufacturer: string;
  model: string;
  category: EquipmentCategoryValue;
  quantity: number;
  /** Snapshot unit price, normalized to 2 decimals (AD-8). */
  unitPrice: string;
  /** Matched existing model, or null when it will be created (new model). */
  equipmentId: string | null;
}

export interface ValidatedRow {
  rowNumber: number;
  values: Record<ImportField, string>;
  outcome: RowOutcome;
  /** True when the referenced model isn't in the catalog yet and will be created. */
  newModel: boolean;
  /** Blocking errors (outcome 'error') or the skip reason (outcome 'skip'); empty when clean. */
  reasons: RowReason[];
  /** Present when outcome !== 'error'. */
  resolved: ResolvedRow | null;
}

export interface ValidationSummary {
  total: number;
  toImport: number;
  skipped: number;
  errors: number;
  newModels: number;
}

export interface ValidationReport {
  /** False when the file is rejected structurally before any row is validated. */
  ok: boolean;
  error?: string;
  sheets: string[];
  sheetName?: string;
  duplicatePolicy: DuplicatePolicy;
  rows: ValidatedRow[];
  summary: ValidationSummary;
}

export type ValidateInput = PreviewInput;

/** Normalize a raw category cell to one of the six enum values, or null. */
function resolveCategory(raw: string): EquipmentCategoryValue | null {
  const norm = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (norm === '') return null;
  return EQUIPMENT_CATEGORIES.find((c) => c.toLowerCase() === norm) ?? null;
}

const EMPTY_SUMMARY: ValidationSummary = { total: 0, toImport: 0, skipped: 0, errors: 0, newModels: 0 };

/** Fold a structural rejection from the preview into a validation report. */
function structuralReport(preview: ImportPreview): ValidationReport {
  return {
    ok: false,
    error: preview.error,
    sheets: preview.sheets,
    sheetName: preview.sheetName,
    duplicatePolicy: preview.duplicatePolicy,
    rows: [],
    summary: EMPTY_SUMMARY,
  };
}

/** Collect per-cell formula/merged-cell violations (FR-20). */
function cellStructureErrors(row: RawRow): RowReason[] {
  const out: RowReason[] = [];
  for (const field of IMPORT_FIELDS) {
    const cell: RawCell = row.cells[field];
    if (cell.isFormula) out.push({ field, message: `${FIELD_LABELS[field]} is a formula cell, which isn't allowed.` });
    if (cell.isMerged) out.push({ field, message: `${FIELD_LABELS[field]} is a merged cell, which isn't allowed.` });
  }
  return out;
}

/**
 * Validate a chosen sheet into a row-referenced report (FR-20, AD-7). Reads the
 * raw rows (with formula/merged flags), checks each row for malformed/locale
 * numbers, unknown categories, formula/merged cells, unknown/archived suppliers,
 * and resolves each model to an existing catalog entry or a to-be-created new
 * model. Then resolves duplicates: in-file duplicates first (first occurrence
 * wins), then DB duplicates, applying the chosen policy so every row gets exactly
 * one terminal outcome (import / skip / error). No writes — apply is Story 5.3.
 */
export async function validateImport(input: ValidateInput): Promise<ValidationReport> {
  const preview = previewImport(input);
  if (!preview.ok) return structuralReport(preview);

  const extracted = extractSheet(input.buffer, input.sheetName);
  // previewImport already succeeded, so extractSheet succeeds too; guard for types.
  if (!extracted.ok) return structuralReport(preview);
  const rawRows = extracted.rows;

  // Batch the reference data the app scale allows loading wholesale.
  const [suppliers, equipment, purchaseLines] = await Promise.all([
    prisma.supplier.findMany({ select: { id: true, name: true, archivedAt: true } }),
    prisma.equipment.findMany({ select: { id: true, manufacturer: true, model: true, category: true } }),
    prisma.purchaseItem.findMany({
      select: { equipmentId: true, quantity: true, unitPriceSnapshot: true, purchase: { select: { supplierId: true } } },
    }),
  ]);

  const supplierByName = new Map<string, { id: string; name: string; archivedAt: Date | null }>();
  for (const s of suppliers) supplierByName.set(s.name.trim().toLowerCase(), s);

  const equipmentByKey = new Map<string, { id: string; category: string }>();
  const equipmentKey = (mfr: string, model: string) => `${mfr.trim().toLowerCase()}|${model.trim().toLowerCase()}`;
  for (const e of equipment) equipmentByKey.set(equipmentKey(e.manufacturer, e.model), { id: e.id, category: e.category });

  const dbLineKeys = new Set<string>();
  const lineKey = (supplierId: string, equipmentId: string, qty: number, unitPrice: string) =>
    `${supplierId}|${equipmentId}|${qty}|${unitPrice}`;
  for (const pl of purchaseLines) {
    dbLineKeys.add(lineKey(pl.purchase.supplierId, pl.equipmentId, pl.quantity, Number(pl.unitPriceSnapshot).toFixed(2)));
  }

  // First pass: per-row field validation → resolved shape or blocking errors.
  const rows: ValidatedRow[] = rawRows.map((raw) => {
    const values = toPreviewRow(raw).values;
    const reasons: RowReason[] = cellStructureErrors(raw);

    const supplierText = cellText(raw, 'supplier').trim();
    const manufacturer = cellText(raw, 'manufacturer').trim();
    const model = cellText(raw, 'model').trim();
    const categoryText = cellText(raw, 'category').trim();

    if (supplierText === '') reasons.push({ field: 'supplier', message: 'Supplier is required.' });
    if (manufacturer === '') reasons.push({ field: 'manufacturer', message: 'Manufacturer is required.' });
    if (model === '') reasons.push({ field: 'model', message: 'Model is required.' });

    const category = resolveCategory(categoryText);
    if (categoryText === '') {
      reasons.push({ field: 'category', message: 'Category is required.' });
    } else if (category == null) {
      reasons.push({ field: 'category', message: `Unknown category "${categoryText}".` });
    }

    const qtyParse = parseLocaleNumber(raw.cells.quantity.value);
    let quantity: number | null = null;
    if (!qtyParse.ok) {
      reasons.push({ field: 'quantity', message: `Quantity: ${qtyParse.reason}.` });
    } else if (!Number.isInteger(qtyParse.value) || qtyParse.value <= 0) {
      reasons.push({ field: 'quantity', message: 'Quantity must be a whole number greater than 0.' });
    } else {
      quantity = qtyParse.value;
    }

    const priceParse = parseLocaleNumber(raw.cells.unitPrice.value);
    let unitPrice: string | null = null;
    if (!priceParse.ok) {
      reasons.push({ field: 'unitPrice', message: `Unit price: ${priceParse.reason}.` });
    } else if (priceParse.value < 0) {
      reasons.push({ field: 'unitPrice', message: 'Unit price must be zero or greater.' });
    } else {
      unitPrice = priceParse.value.toFixed(2);
    }

    // Supplier must resolve to an existing, active supplier (imports don't create suppliers).
    let supplierId: string | null = null;
    let supplierName = supplierText;
    if (supplierText !== '') {
      const match = supplierByName.get(supplierText.toLowerCase());
      if (!match) {
        reasons.push({ field: 'supplier', message: `Unknown supplier "${supplierText}".` });
      } else if (match.archivedAt) {
        reasons.push({ field: 'supplier', message: `Supplier "${match.name}" is archived.` });
      } else {
        supplierId = match.id;
        supplierName = match.name;
      }
    }

    // Model resolves to an existing catalog entry, or is flagged as a new model to create.
    let equipmentId: string | null = null;
    let newModel = false;
    if (manufacturer !== '' && model !== '' && category != null) {
      const existing = equipmentByKey.get(equipmentKey(manufacturer, model));
      if (existing) {
        equipmentId = existing.id;
        if (existing.category !== category) {
          reasons.push({
            field: 'category',
            message: `Category "${category}" doesn't match the existing model's category "${existing.category}".`,
          });
        }
      } else {
        newModel = true;
      }
    }

    if (reasons.length > 0 || supplierId == null || category == null || quantity == null || unitPrice == null) {
      return { rowNumber: raw.rowNumber, values, outcome: 'error', newModel, reasons, resolved: null };
    }

    const resolved: ResolvedRow = {
      supplierId,
      supplierName,
      manufacturer,
      model,
      category,
      quantity,
      unitPrice,
      equipmentId,
    };
    return { rowNumber: raw.rowNumber, values, outcome: 'import', newModel, reasons: [], resolved };
  });

  // Second pass: duplicate resolution — in-file first, then DB — with the chosen policy.
  const seenInFile = new Set<string>();
  const rowIdentity = (r: ResolvedRow): string => {
    const eq = r.equipmentId ?? `new:${equipmentKey(r.manufacturer, r.model)}|${r.category}`;
    return `${r.supplierId}|${eq}|${r.quantity}|${r.unitPrice}`;
  };

  for (const row of rows) {
    if (row.outcome !== 'import' || row.resolved == null) continue;
    const identity = rowIdentity(row.resolved);

    const isInFileDuplicate = seenInFile.has(identity);
    seenInFile.add(identity);

    const isDbDuplicate =
      row.resolved.equipmentId != null &&
      dbLineKeys.has(
        lineKey(row.resolved.supplierId, row.resolved.equipmentId, row.resolved.quantity, row.resolved.unitPrice),
      );

    if (input.duplicatePolicy === 'skip' && (isInFileDuplicate || isDbDuplicate)) {
      const where = isInFileDuplicate ? 'earlier in this file' : 'an existing purchase';
      row.outcome = 'skip';
      row.reasons = [{ field: 'row', message: `Duplicate of ${where}; skipped per duplicate policy.` }];
    }
    // Policy 'new': duplicates are kept and imported as-is (treat-as-new).
  }

  const summary: ValidationSummary = {
    total: rows.length,
    toImport: rows.filter((r) => r.outcome === 'import').length,
    skipped: rows.filter((r) => r.outcome === 'skip').length,
    errors: rows.filter((r) => r.outcome === 'error').length,
    newModels: rows.filter((r) => r.outcome === 'import' && r.newModel).length,
  };

  return {
    ok: true,
    sheets: preview.sheets,
    sheetName: preview.sheetName,
    duplicatePolicy: input.duplicatePolicy,
    rows,
    summary,
  };
}

// ── Story 5.3: confirmation & atomic ordered apply (FR-21, AD-7) ────────────

/** Raised when the confirmed apply can't proceed (structural / stale / blocked). */
export class ImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImportError';
  }
}

export interface ApplyInput extends ValidateInput {
  /** Client-generated key (per validation) making apply at-most-once. */
  idempotencyKey: string;
  /** Proceed even if some rows have blocking errors, importing only the valid ones. */
  validRowsOnly: boolean;
  /** The `toImport` count the user confirmed against; a mismatch aborts (stale preview). */
  expectedImport: number;
  actorId?: string | null;
}

export interface ApplyResult {
  imported: number;
  skipped: number;
  /** True when this key was already applied — the stored summary is returned, nothing re-raised. */
  replayed: boolean;
}

/** Distinct new models to create, keyed by manufacturer|model (first row wins on category/price). */
function collectNewModels(importRows: ValidatedRow[]): Map<string, ResolvedRow> {
  const byKey = new Map<string, ResolvedRow>();
  for (const row of importRows) {
    const r = row.resolved;
    if (r == null || r.equipmentId != null) continue;
    const key = `${r.manufacturer.trim().toLowerCase()}|${r.model.trim().toLowerCase()}`;
    if (!byKey.has(key)) byKey.set(key, r);
  }
  return byKey;
}

/**
 * Confirm and apply a validated import in one transaction (FR-21, AD-7). Order of
 * operations inside `$transaction`:
 *  1. Idempotency check first — if this key already committed, return its stored
 *     summary and re-raise nothing (survives a retry after a lost response).
 *  2. Re-validate authoritatively against committed DB (catches a supplier/model
 *     archived between preview and confirm). A structural failure, an
 *     errors-present file without `validRowsOnly`, or a `toImport` that no longer
 *     matches what the user confirmed aborts the whole batch — no partial writes.
 *  3. Create each distinct new model (Equipment + 1:1 InventoryItem at zero)
 *     BEFORE any purchase references it (equipment-before-purchase ordering).
 *  4. Group importable rows by supplier into Posted purchases with snapshot prices,
 *     raising stock through the same InventoryService path as Epic 4 (`receiveTx`).
 *  5. Persist the ImportBatch (unique key) so a later replay short-circuits, and
 *     log the apply (AD-9). The unique key is the concurrency backstop: a racing
 *     duplicate fails the insert, rolls back, and returns the winner's summary.
 */
export async function applyImport(input: ApplyInput): Promise<ApplyResult> {
  try {
    return await prisma.$transaction(
      async (tx) => {
        const prior = await tx.importBatch.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
        if (prior) {
          return { imported: prior.importedCount, skipped: prior.skippedCount, replayed: true };
        }

        // Authoritative re-validation against currently-committed reference data.
        const report = await validateImport(input);
        if (!report.ok) throw new ImportError(report.error ?? 'This file can’t be imported.');
        if (report.summary.errors > 0 && !input.validRowsOnly) {
          throw new ImportError('Some rows have blocking errors; fix them or choose to import valid rows only.');
        }
        if (report.summary.toImport !== input.expectedImport) {
          throw new ImportError(
            'The file changed since you reviewed it (a supplier or model may have been archived). Re-check and confirm again.',
          );
        }

        const skipped = report.summary.skipped;
        const importRows = report.rows.filter((r) => r.outcome === 'import' && r.resolved != null);
        if (importRows.length === 0) {
          // Nothing to import (e.g. wholly-invalid under validRowsOnly): write nothing.
          return { imported: 0, skipped, replayed: false };
        }

        // 1) Equipment-before-purchase: create each distinct new model + its InventoryItem.
        const newModels = collectNewModels(importRows);
        const equipmentIdByKey = new Map<string, string>();
        for (const [key, r] of newModels) {
          const equipment = await tx.equipment.create({
            data: {
              manufacturer: r.manufacturer,
              model: r.model,
              category: r.category as EquipmentCategory,
              specs: {} as Prisma.InputJsonValue,
              price: new Prisma.Decimal(r.unitPrice),
              inventoryItem: { create: { total: 0, available: 0, reserved: 0 } },
            },
          });
          equipmentIdByKey.set(key, equipment.id);
          await recordActivity(tx, {
            actorId: input.actorId,
            action: 'equipment.create',
            entityType: 'Equipment',
            entityId: equipment.id,
            detail: { via: 'import', idempotencyKey: input.idempotencyKey },
          });
        }

        const equipmentIdFor = (r: ResolvedRow): string => {
          if (r.equipmentId != null) return r.equipmentId;
          const key = `${r.manufacturer.trim().toLowerCase()}|${r.model.trim().toLowerCase()}`;
          const id = equipmentIdByKey.get(key);
          if (!id) throw new ImportError('A new model failed to resolve during apply.');
          return id;
        };

        // Resolve every line's InventoryItem up front (existing + just-created).
        const allEquipmentIds = [...new Set(importRows.map((row) => equipmentIdFor(row.resolved!)))];
        const inventoryItems = await tx.inventoryItem.findMany({
          where: { equipmentId: { in: allEquipmentIds } },
          select: { id: true, equipmentId: true },
        });
        const invByEquipmentId = new Map(inventoryItems.map((iv) => [iv.equipmentId, iv.id]));

        // 2) Group by supplier → one Posted purchase per supplier, snapshot-priced.
        const bySupplier = new Map<string, ValidatedRow[]>();
        for (const row of importRows) {
          const sid = row.resolved!.supplierId;
          (bySupplier.get(sid) ?? bySupplier.set(sid, []).get(sid)!).push(row);
        }

        const postedAt = new Date();
        for (const [supplierId, supplierRows] of bySupplier) {
          const purchase = await tx.purchase.create({
            data: {
              supplierId,
              purchaseDate: postedAt,
              status: 'Posted',
              postedAt,
              items: {
                create: supplierRows.map((row) => ({
                  equipmentId: equipmentIdFor(row.resolved!),
                  quantity: row.resolved!.quantity,
                  unitPriceSnapshot: row.resolved!.unitPrice,
                })),
              },
            },
          });
          await recordActivity(tx, {
            actorId: input.actorId,
            action: 'purchase.import',
            entityType: 'Purchase',
            entityId: purchase.id,
            detail: { supplierId, itemCount: supplierRows.length, idempotencyKey: input.idempotencyKey },
          });

          // 3) Raise stock through the Epic 4 posting path (row-locked, invariant re-asserted).
          for (const row of supplierRows) {
            const equipmentId = equipmentIdFor(row.resolved!);
            const inventoryItemId = invByEquipmentId.get(equipmentId);
            if (!inventoryItemId) throw new ImportError('A model is missing its inventory record.');
            await receiveTx(tx, inventoryItemId, row.resolved!.quantity, input.actorId, {
              purchaseId: purchase.id,
              via: 'import',
            });
          }
        }

        const imported = importRows.length;
        await tx.importBatch.create({
          data: {
            idempotencyKey: input.idempotencyKey,
            importedCount: imported,
            skippedCount: skipped,
            createdBy: input.actorId ?? null,
          },
        });
        await recordActivity(tx, {
          actorId: input.actorId,
          action: 'import.apply',
          entityType: 'ImportBatch',
          entityId: input.idempotencyKey,
          detail: { imported, skipped, newModels: newModels.size, purchases: bySupplier.size },
        });

        return { imported, skipped, replayed: false };
      },
      { maxWait: 15_000, timeout: 120_000 },
    );
  } catch (err) {
    // Concurrency backstop: a racing apply with the same key won the unique insert.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const winner = await prisma.importBatch.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (winner) {
        return { imported: winner.importedCount, skipped: winner.skippedCount, replayed: true };
      }
    }
    throw err;
  }
}
