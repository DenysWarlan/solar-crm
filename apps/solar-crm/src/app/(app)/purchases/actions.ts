'use server';

import { revalidatePath } from 'next/cache';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import { purchaseCreateSchema, type PurchaseCreateInput } from '@/lib/schemas';
import { createPurchase, postPurchase, PurchaseError } from '@/modules/purchases/purchase.service';

export interface PurchaseActionResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  purchaseId?: string;
}

function flattenFieldErrors(
  parsed: ReturnType<typeof purchaseCreateSchema.safeParse>,
): Record<string, string> {
  if (parsed.success) return {};
  const out: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path.join('.') || 'form';
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/**
 * Create a Draft purchase (FR-16, AD-8). RBAC gate (AD-5) then server-side
 * re-validation (AD-6); the service re-checks the supplier is active and every
 * item's equipment is active, and snapshots the unit price per line.
 */
export async function createPurchaseAction(
  input: PurchaseCreateInput,
): Promise<PurchaseActionResult> {
  let actor;
  try {
    actor = await requireRole('purchases', 'create');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  const parsed = purchaseCreateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: 'Please fix the highlighted fields.',
      fieldErrors: flattenFieldErrors(parsed),
    };
  }

  try {
    const purchase = await createPurchase(parsed.data, actor.id);
    revalidatePath('/purchases');
    revalidatePath(`/suppliers/${parsed.data.supplierId}`);
    return { ok: true, purchaseId: purchase.id };
  } catch (err) {
    if (err instanceof PurchaseError) return { ok: false, error: err.message };
    throw err;
  }
}

/**
 * Post a Draft purchase into inventory (FR-18). RBAC gate (AD-5) then the service
 * raises stock and flips the purchase to Posted in one row-locked, idempotent
 * transaction — a double-submit finds it already Posted and is a safe no-op.
 */
export async function postPurchaseAction(purchaseId: string): Promise<PurchaseActionResult> {
  let actor;
  try {
    actor = await requireRole('purchases', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  try {
    await postPurchase(purchaseId, actor.id);
    revalidatePath('/purchases');
    revalidatePath(`/purchases/${purchaseId}`);
    revalidatePath('/inventory');
    return { ok: true, purchaseId };
  } catch (err) {
    if (err instanceof PurchaseError) return { ok: false, error: err.message };
    throw err;
  }
}
