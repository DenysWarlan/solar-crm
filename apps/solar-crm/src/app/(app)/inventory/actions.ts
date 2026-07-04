'use server';

import { revalidatePath } from 'next/cache';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import { inventoryCorrectionSchema } from '@/lib/schemas';
import { correctStock, InventoryError } from '@/modules/inventory/inventory.service';

export interface InventoryActionResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  total?: number;
  available?: number;
  reserved?: number;
}

/**
 * Manual stock correction (FR-13, Story 3.5). RBAC-gated (inventory:update), then
 * Zod re-validation (int >= 0), then the row-locked service applies it and
 * re-asserts the invariant. A new-total-below-reserved rejection surfaces as a
 * field error on `total`.
 */
export async function correctStockAction(
  equipmentId: string,
  input: { total: string },
): Promise<InventoryActionResult> {
  let actor;
  try {
    actor = await requireRole('inventory', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  const parsed = inventoryCorrectionSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || 'form';
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, error: 'Please fix the highlighted field.', fieldErrors };
  }

  try {
    const res = await correctStock(equipmentId, parsed.data.total, actor.id);
    revalidatePath('/inventory');
    revalidatePath(`/equipment/${equipmentId}`);
    return { ok: true, total: res.total, available: res.available, reserved: res.reserved };
  } catch (err) {
    if (err instanceof InventoryError) {
      return { ok: false, error: err.message, fieldErrors: { total: err.message } };
    }
    throw err;
  }
}
