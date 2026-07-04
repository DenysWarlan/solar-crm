'use server';

import { revalidatePath } from 'next/cache';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import { supplierFormSchema, type SupplierFormInput } from '@/lib/schemas';
import {
  createSupplier,
  updateSupplier,
  getSupplier,
  unarchiveSupplier,
  deleteOrArchiveSupplier,
  type DeleteDecision,
} from '@/modules/suppliers/supplier.service';
import type { SupplierFormValues } from './supplier-form-sheet';

export interface SupplierActionResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  supplierId?: string;
}

function flattenFieldErrors(
  parsed: ReturnType<typeof supplierFormSchema.safeParse>,
): Record<string, string> {
  if (parsed.success) return {};
  const out: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path.join('.') || 'form';
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** Create a supplier (FR-15). RBAC gate (AD-5) then server re-validation (AD-6). */
export async function createSupplierAction(
  input: SupplierFormInput,
): Promise<SupplierActionResult> {
  let actor;
  try {
    actor = await requireRole('suppliers', 'create');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  const parsed = supplierFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: 'Please fix the highlighted fields.',
      fieldErrors: flattenFieldErrors(parsed),
    };
  }

  const supplier = await createSupplier(parsed.data, actor.id);
  revalidatePath('/suppliers');
  return { ok: true, supplierId: supplier.id };
}

/** Update a supplier (FR-15). Same guard + re-validation; writes an activity entry. */
export async function updateSupplierAction(
  id: string,
  input: SupplierFormInput,
): Promise<SupplierActionResult> {
  let actor;
  try {
    actor = await requireRole('suppliers', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  const parsed = supplierFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: 'Please fix the highlighted fields.',
      fieldErrors: flattenFieldErrors(parsed),
    };
  }

  await updateSupplier(id, parsed.data, actor.id);
  revalidatePath('/suppliers');
  revalidatePath(`/suppliers/${id}`);
  return { ok: true, supplierId: id };
}

/** Load a supplier into the edit form's string-shaped values. */
export async function getSupplierForEditAction(id: string): Promise<SupplierFormValues | null> {
  try {
    await requireRole('suppliers', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return null;
    throw err;
  }
  const supplier = await getSupplier(id);
  if (!supplier) return null;
  return {
    id: supplier.id,
    name: supplier.name,
    email: supplier.email ?? '',
    phone: supplier.phone ?? '',
    contactName: supplier.contactName ?? '',
    notes: supplier.notes ?? '',
  };
}

/** Return a supplier to default lists/pickers by clearing archivedAt (FR-28, AD-10). */
export async function unarchiveSupplierAction(id: string): Promise<SupplierActionResult> {
  let actor;
  try {
    actor = await requireRole('suppliers', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }
  await unarchiveSupplier(id, actor.id);
  revalidatePath('/suppliers');
  revalidatePath(`/suppliers/${id}`);
  return { ok: true, supplierId: id };
}

export interface DeleteOrArchiveResult extends SupplierActionResult {
  decision?: DeleteDecision;
}

/**
 * Delete when unreferenced, otherwise archive (FR-15, FR-28, AD-10). Returns the
 * decision so the UI can explain "archived because it is referenced by purchases".
 */
export async function deleteOrArchiveSupplierAction(id: string): Promise<DeleteOrArchiveResult> {
  let actor;
  try {
    actor = await requireRole('suppliers', 'delete');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }
  const decision = await deleteOrArchiveSupplier(id, actor.id);
  revalidatePath('/suppliers');
  revalidatePath(`/suppliers/${id}`);
  return { ok: true, supplierId: id, decision };
}
