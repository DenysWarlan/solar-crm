'use server';

import { revalidatePath } from 'next/cache';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import { IMPORT_MAX_BYTES } from '@/lib/excel/parse';
import {
  previewImport,
  validateImport,
  applyImport,
  ImportError,
  type ImportPreview,
  type ValidationReport,
  type ApplyResult,
  type DuplicatePolicy,
} from '@/modules/import/import.service';

export type PreviewActionResult =
  | { ok: true; preview: ImportPreview }
  | { ok: false; error: string };

export type ValidateActionResult =
  | { ok: true; report: ValidationReport }
  | { ok: false; error: string };

export type ApplyActionResult =
  | { ok: true; result: ApplyResult }
  | { ok: false; error: string };

/** Accepted upload extensions (FR-19). MIME is unreliable across OSes, so we gate on suffix. */
const ACCEPTED_EXTENSIONS = ['.xlsx', '.xls'];

function hasAcceptedExtension(name: string): boolean {
  const lower = name.toLowerCase();
  return ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function coercePolicy(raw: FormDataEntryValue | null): DuplicatePolicy {
  return raw === 'new' ? 'new' : 'skip';
}

type ParsedUpload =
  | { ok: true; buffer: Buffer; sheetName?: string; duplicatePolicy: DuplicatePolicy }
  | { ok: false; error: string };

/** Shared upload gate: extension + size caps enforced before reading bytes (OOM guard). */
async function readUpload(formData: FormData): Promise<ParsedUpload> {
  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: 'Choose a spreadsheet file to import.' };
  }
  if (!hasAcceptedExtension(file.name)) {
    return { ok: false, error: 'Only .xlsx and .xls files are supported.' };
  }
  if (file.size > IMPORT_MAX_BYTES) {
    return { ok: false, error: `File exceeds the ${IMPORT_MAX_BYTES / (1024 * 1024)} MB limit.` };
  }
  const sheetNameRaw = formData.get('sheetName');
  const sheetName = typeof sheetNameRaw === 'string' && sheetNameRaw !== '' ? sheetNameRaw : undefined;
  const duplicatePolicy = coercePolicy(formData.get('duplicatePolicy'));
  const buffer = Buffer.from(await file.arrayBuffer());
  return { ok: true, buffer, sheetName, duplicatePolicy };
}

/**
 * Upload-step preview (FR-19, Story 5.1). RBAC-gated (AD-5). Rejects a wrong
 * extension or an over-cap upload before reading the bytes into a Buffer (OOM
 * guard), then hands the buffer to the pure parse/preview pipeline. Re-invoked
 * with the same file when the user switches worksheets. No DB writes here.
 */
export async function previewImportAction(formData: FormData): Promise<PreviewActionResult> {
  try {
    await requireRole('purchases', 'create');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  const upload = await readUpload(formData);
  if (!upload.ok) return { ok: false, error: upload.error };

  const preview = previewImport({
    buffer: upload.buffer,
    sheetName: upload.sheetName,
    duplicatePolicy: upload.duplicatePolicy,
  });
  return { ok: true, preview };
}

/**
 * Validation-step report (FR-20, Story 5.2). RBAC-gated (AD-5). Runs the same
 * upload gate, then hands the buffer to the DB-backed validator, which flags each
 * row (malformed/locale numbers, unknown category, formula/merged cells, unknown/
 * archived supplier) and resolves duplicates under the chosen policy. Read-only —
 * still no writes (confirm/apply is Story 5.3).
 */
export async function validateImportAction(formData: FormData): Promise<ValidateActionResult> {
  try {
    await requireRole('purchases', 'create');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  const upload = await readUpload(formData);
  if (!upload.ok) return { ok: false, error: upload.error };

  const report = await validateImport({
    buffer: upload.buffer,
    sheetName: upload.sheetName,
    duplicatePolicy: upload.duplicatePolicy,
  });
  return { ok: true, report };
}

/**
 * Confirmation & apply (FR-21, Story 5.3). RBAC-gated (AD-5). Runs the upload gate,
 * then the atomic ordered apply against the same bytes. The idempotency key (per
 * validation) makes a double-submit or retry a no-op that returns the prior summary.
 * On success, revalidates the purchase and inventory lists so the new stock shows.
 */
export async function applyImportAction(formData: FormData): Promise<ApplyActionResult> {
  let actor;
  try {
    actor = await requireRole('purchases', 'create');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  const upload = await readUpload(formData);
  if (!upload.ok) return { ok: false, error: upload.error };

  const idempotencyKey = formData.get('idempotencyKey');
  if (typeof idempotencyKey !== 'string' || idempotencyKey === '') {
    return { ok: false, error: 'Missing import key; re-validate the file and try again.' };
  }
  const validRowsOnly = formData.get('validRowsOnly') === 'true';
  const expectedImport = Number(formData.get('expectedImport'));
  if (!Number.isInteger(expectedImport) || expectedImport < 0) {
    return { ok: false, error: 'Invalid confirmation state; re-validate the file and try again.' };
  }

  try {
    const result = await applyImport({
      buffer: upload.buffer,
      sheetName: upload.sheetName,
      duplicatePolicy: upload.duplicatePolicy,
      idempotencyKey,
      validRowsOnly,
      expectedImport,
      actorId: actor.id,
    });
    revalidatePath('/purchases');
    revalidatePath('/inventory');
    return { ok: true, result };
  } catch (err) {
    if (err instanceof ImportError) return { ok: false, error: err.message };
    throw err;
  }
}
