'use server';

import { revalidatePath } from 'next/cache';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import {
  createUser,
  updateUserRole,
  setUserActive,
  UsersError,
} from '@/modules/users/users.service';
import { userRoleSchema, type UserRoleValue } from '@/lib/schemas';

export interface UserActionResult {
  ok: boolean;
  error?: string;
}

/**
 * User administration is Admin-only. It rides the `settings` capability, which
 * the RBAC matrix grants to Admin alone — the same gate as the rest of the admin
 * area (PRD §10, FR-26). Every action re-asserts it server-side.
 */
async function authorize(): Promise<{ ok: true; actorId: string } | { ok: false; error: string }> {
  try {
    const actor = await requireRole('settings', 'update');
    return { ok: true, actorId: actor.id };
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }
}

function fail(err: unknown): UserActionResult {
  if (err instanceof UsersError) return { ok: false, error: err.message };
  throw err;
}

export async function createUserAction(formData: FormData): Promise<UserActionResult> {
  const auth = await authorize();
  if (!auth.ok) return { ok: false, error: auth.error };

  try {
    await createUser(
      {
        email: String(formData.get('email') ?? ''),
        name: String(formData.get('name') ?? ''),
        role: String(formData.get('role') ?? '') as UserRoleValue,
        password: String(formData.get('password') ?? ''),
      },
      auth.actorId,
    );
    revalidatePath('/users');
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function updateUserRoleAction(
  userId: string,
  role: string,
): Promise<UserActionResult> {
  const auth = await authorize();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = userRoleSchema.safeParse(role);
  if (!parsed.success) return { ok: false, error: 'Choose a valid role.' };

  try {
    await updateUserRole(userId, parsed.data, auth.actorId);
    revalidatePath('/users');
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function setUserActiveAction(
  userId: string,
  isActive: boolean,
): Promise<UserActionResult> {
  const auth = await authorize();
  if (!auth.ok) return { ok: false, error: auth.error };

  try {
    await setUserActive(userId, isActive, auth.actorId);
    revalidatePath('/users');
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}
