'use server';

import { revalidatePath } from 'next/cache';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import { equipmentFormSchema, type EquipmentFormInput } from '@/lib/schemas';
import {
  createEquipment,
  updateEquipment,
  deleteOrArchiveEquipment,
  unarchiveEquipment,
  EquipmentValidationError,
} from '@/modules/equipment/equipment.service';

export interface EquipmentActionResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  equipmentId?: string;
}

function flattenFieldErrors(
  parsed: ReturnType<typeof equipmentFormSchema.safeParse>,
): Record<string, string> {
  if (parsed.success) return {};
  const out: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path.join('.') || 'form';
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** Create an equipment model (FR-12). RBAC gate then server-side re-validation (AD-5/AD-6). */
export async function createEquipmentAction(
  input: EquipmentFormInput,
): Promise<EquipmentActionResult> {
  let actor;
  try {
    actor = await requireRole('equipment', 'create');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  const parsed = equipmentFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: 'Please fix the highlighted fields.',
      fieldErrors: flattenFieldErrors(parsed),
    };
  }

  const equipment = await createEquipment(
    { ...parsed.data, specs: parsed.data.specs as Record<string, unknown> },
    actor.id,
  );
  revalidatePath('/equipment');
  return { ok: true, equipmentId: equipment.id };
}

/** Update an equipment model (FR-12). Category-lock violations surface a message. */
export async function updateEquipmentAction(
  id: string,
  input: EquipmentFormInput,
): Promise<EquipmentActionResult> {
  let actor;
  try {
    actor = await requireRole('equipment', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  const parsed = equipmentFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: 'Please fix the highlighted fields.',
      fieldErrors: flattenFieldErrors(parsed),
    };
  }

  try {
    await updateEquipment(
      id,
      { ...parsed.data, specs: parsed.data.specs as Record<string, unknown> },
      actor.id,
    );
    revalidatePath('/equipment');
    revalidatePath(`/equipment/${id}`);
    return { ok: true, equipmentId: id };
  } catch (err) {
    if (err instanceof EquipmentValidationError) {
      return { ok: false, error: err.message, fieldErrors: err.fieldErrors };
    }
    throw err;
  }
}

/** Delete when unreferenced, otherwise archive (FR-28). */
export async function deleteEquipmentAction(id: string): Promise<EquipmentActionResult & { action?: 'delete' | 'archive' }> {
  let actor;
  try {
    actor = await requireRole('equipment', 'delete');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }
  const decision = await deleteOrArchiveEquipment(id, actor.id);
  revalidatePath('/equipment');
  revalidatePath(`/equipment/${id}`);
  return { ok: true, action: decision.action };
}

/** Restore an archived model to the catalog (AD-10). */
export async function unarchiveEquipmentAction(id: string): Promise<EquipmentActionResult> {
  let actor;
  try {
    actor = await requireRole('equipment', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }
  await unarchiveEquipment(id, actor.id);
  revalidatePath('/equipment');
  revalidatePath(`/equipment/${id}`);
  return { ok: true, equipmentId: id };
}
