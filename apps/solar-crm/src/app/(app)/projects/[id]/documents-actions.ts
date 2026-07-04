'use server';

import { revalidatePath } from 'next/cache';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import {
  uploadProjectDocument,
  deleteProjectDocument,
  DocumentError,
  DOCUMENT_CATEGORIES,
  type DocumentCategory,
} from '@/modules/documents/documents.service';

export interface DocumentActionResult {
  ok: boolean;
  error?: string;
}

/**
 * Upload a typed project document (FR-24). Gated on `documents:create`. The file
 * bytes travel in the FormData; the service enforces the MIME allow-list, size
 * cap, and the Warranty gate.
 */
export async function uploadDocumentAction(
  formData: FormData,
): Promise<DocumentActionResult> {
  let actor;
  try {
    actor = await requireRole('documents', 'create');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  const projectId = String(formData.get('projectId') ?? '');
  const category = String(formData.get('category') ?? '') as DocumentCategory;
  const file = formData.get('file');

  if (!projectId) return { ok: false, error: 'Missing project.' };
  if (!DOCUMENT_CATEGORIES.includes(category)) {
    return { ok: false, error: 'Choose a valid document type.' };
  }
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: 'Choose a file to upload.' };
  }

  const bytes = Buffer.from(await file.arrayBuffer());

  try {
    await uploadProjectDocument(
      {
        projectId,
        category,
        fileName: file.name,
        mimeType: file.type,
        bytes,
      },
      actor.id,
    );
    revalidatePath(`/projects/${projectId}`);
    return { ok: true };
  } catch (err) {
    if (err instanceof DocumentError) return { ok: false, error: err.message };
    throw err;
  }
}

/** Delete a project document (FR-24). Gated on `documents:delete`. */
export async function deleteDocumentAction(
  projectId: string,
  documentId: string,
): Promise<DocumentActionResult> {
  let actor;
  try {
    actor = await requireRole('documents', 'delete');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  try {
    await deleteProjectDocument(documentId, actor.id);
    revalidatePath(`/projects/${projectId}`);
    return { ok: true };
  } catch (err) {
    if (err instanceof DocumentError) return { ok: false, error: err.message };
    throw err;
  }
}
