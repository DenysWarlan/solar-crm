'use server';

import { revalidatePath } from 'next/cache';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import { clientFormSchema, type ClientFormInput } from '@/lib/schemas';
import {
  createClient,
  updateClient,
  findDuplicateClients,
  getClientDetail,
  unarchiveClient,
  deleteOrArchiveClient,
  type DuplicateMatch,
  type DeleteDecision,
} from '@/modules/clients/client.service';
import type { ClientFormValues } from './client-form-sheet';

export interface ClientActionResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  clientId?: string;
}

function flattenFieldErrors(
  errors: ReturnType<typeof clientFormSchema.safeParse>,
): Record<string, string> {
  if (errors.success) return {};
  const out: Record<string, string> = {};
  for (const issue of errors.error.issues) {
    const key = issue.path.join('.') || 'form';
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** Create a client (FR-5). Re-validates server-side (AD-6) after the RBAC gate (AD-5). */
export async function createClientAction(
  input: ClientFormInput,
): Promise<ClientActionResult> {
  let actor;
  try {
    actor = await requireRole('clients', 'create');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  const parsed = clientFormSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Please fix the highlighted fields.', fieldErrors: flattenFieldErrors(parsed) };
  }

  const client = await createClient(parsed.data, actor.id);
  revalidatePath('/clients');
  return { ok: true, clientId: client.id };
}

/** Update a client (FR-5). Same guard + re-validation; writes an activity entry. */
export async function updateClientAction(
  id: string,
  input: ClientFormInput,
): Promise<ClientActionResult> {
  let actor;
  try {
    actor = await requireRole('clients', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  const parsed = clientFormSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Please fix the highlighted fields.', fieldErrors: flattenFieldErrors(parsed) };
  }

  await updateClient(id, parsed.data, actor.id);
  revalidatePath('/clients');
  revalidatePath(`/clients/${id}`);
  return { ok: true, clientId: id };
}

/** Load a client (with addresses) into the edit form's string-shaped values. */
export async function getClientForEditAction(id: string): Promise<ClientFormValues | null> {
  try {
    await requireRole('clients', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return null;
    throw err;
  }
  const client = await getClientDetail(id);
  if (!client) return null;
  return {
    id: client.id,
    name: client.name,
    email: client.email ?? '',
    phone: client.phone ?? '',
    addresses: client.addresses.map((a) => ({
      id: a.id,
      label: a.label ?? '',
      line1: a.line1,
      line2: a.line2 ?? '',
      city: a.city,
      region: a.region ?? '',
      postalCode: a.postalCode ?? '',
      country: a.country ?? '',
    })),
  };
}

/** Return a client to default lists/pickers by clearing archivedAt (FR-28, AD-10). */
export async function unarchiveClientAction(id: string): Promise<ClientActionResult> {
  let actor;
  try {
    actor = await requireRole('clients', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }
  await unarchiveClient(id, actor.id);
  revalidatePath('/clients');
  revalidatePath(`/clients/${id}`);
  return { ok: true, clientId: id };
}

export interface DeleteOrArchiveResult extends ClientActionResult {
  decision?: DeleteDecision;
}

/**
 * Delete when unreferenced, otherwise archive (FR-28, AD-10). Returns the
 * decision so the UI can explain "archived because it is referenced by …".
 */
export async function deleteOrArchiveClientAction(id: string): Promise<DeleteOrArchiveResult> {
  let actor;
  try {
    actor = await requireRole('clients', 'delete');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }
  const decision = await deleteOrArchiveClient(id, actor.id);
  revalidatePath('/clients');
  revalidatePath(`/clients/${id}`);
  return { ok: true, clientId: id, decision };
}

/** Non-blocking duplicate check (FR-5) surfaced as a soft warning in the form. */
export async function checkDuplicatesAction(
  input: { email?: string; phone?: string },
  excludeId?: string,
): Promise<DuplicateMatch[]> {
  try {
    await requireRole('clients', 'read');
  } catch (err) {
    if (err instanceof AuthorizationError) return [];
    throw err;
  }
  return findDuplicateClients(input, excludeId);
}
