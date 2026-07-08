'use server';

import { revalidatePath } from 'next/cache';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import { updateSettings, SettingsError } from '@/modules/settings/settings.service';
import { settingsUpdateSchema } from '@/lib/schemas';

export interface SettingsActionResult {
  ok: boolean;
  error?: string;
}

/**
 * Settings administration is Admin-only. It rides the `settings` capability,
 * which the RBAC matrix grants to Admin alone (PRD §10, FR-27). The action
 * re-asserts it server-side before any write.
 */
export async function updateSettingsAction(
  formData: FormData,
): Promise<SettingsActionResult> {
  let actorId: string;
  try {
    const actor = await requireRole('settings', 'update');
    actorId = actor.id;
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  const parsed = settingsUpdateSchema.safeParse({
    companyName: String(formData.get('companyName') ?? ''),
    companyEmail: String(formData.get('companyEmail') ?? ''),
    companyPhone: String(formData.get('companyPhone') ?? ''),
    companyAddress: String(formData.get('companyAddress') ?? ''),
    defaultCurrency: String(formData.get('defaultCurrency') ?? ''),
    defaultLowStockThreshold: String(formData.get('defaultLowStockThreshold') ?? ''),
    reportingRangeMonths: String(formData.get('reportingRangeMonths') ?? ''),
    laborPricePerKw: String(formData.get('laborPricePerKw') ?? '0'),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid settings.' };
  }

  try {
    await updateSettings(parsed.data, actorId);
    revalidatePath('/settings');
    return { ok: true };
  } catch (err) {
    if (err instanceof SettingsError) return { ok: false, error: err.message };
    throw err;
  }
}
