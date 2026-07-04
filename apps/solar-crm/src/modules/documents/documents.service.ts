/**
 * Project documents domain service (FR-24, AD-2, AD-9). Owns the MIME allow-list,
 * the size cap, the Warranty-slot gate, and the coordination between the metadata
 * rows (Prisma) and the blob store (`lib/storage`). Only `src/modules/*` touches
 * Prisma; the project detail UI + Server Actions call these functions.
 *
 * Warranty gate (FR-24): a Warranty document may be uploaded only while the
 * project is `Completed`. If the project later reverts or is cancelled, existing
 * documents (Warranty included) are retained and remain downloadable — nothing is
 * orphaned — but the Warranty slot re-locks, so no *new* Warranty upload is
 * accepted until the project is `Completed` again.
 */
import { randomUUID } from 'node:crypto';
import { prisma } from '@/lib/db';
import { documentStorage } from '@/lib/storage';
import { recordActivity } from '@/modules/activity/activity.service';
import type { ProjectStatusValue } from '@/modules/projects/project.service';
import type { DocumentCategory } from '@prisma/client';

export type { DocumentCategory };

export class DocumentError extends Error {}

export const DOCUMENT_CATEGORIES: readonly DocumentCategory[] = [
  'Quotation',
  'Contract',
  'Invoice',
  'Warranty',
];

/** MIME allow-list for uploads (FR-24). PDFs and common scanned-doc images. */
export const ALLOWED_MIME_TYPES: ReadonlySet<string> = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
]);

/** Size cap (FR-24): 10 MiB per file. */
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

/** The Warranty slot unlocks only at Completed (FR-24). */
export function isWarrantyUnlocked(status: ProjectStatusValue): boolean {
  return status === 'Completed';
}

export interface ProjectDocumentSummary {
  id: string;
  category: DocumentCategory;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
}

export async function listProjectDocuments(
  projectId: string,
): Promise<ProjectDocumentSummary[]> {
  const rows = await prisma.projectDocument.findMany({
    where: { projectId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      category: true,
      fileName: true,
      mimeType: true,
      sizeBytes: true,
      createdAt: true,
    },
  });
  return rows;
}

export interface UploadDocumentInput {
  projectId: string;
  category: DocumentCategory;
  fileName: string;
  mimeType: string;
  bytes: Buffer;
}

/**
 * Upload a typed document to a project (FR-24). Validates the category, MIME
 * allow-list, and size cap; enforces the Warranty gate; writes the blob first,
 * then commits the metadata row + activity in a transaction. If the commit fails
 * the just-written blob is removed so no orphan blob lingers.
 */
export async function uploadProjectDocument(
  input: UploadDocumentInput,
  actorId?: string | null,
): Promise<ProjectDocumentSummary> {
  const { projectId, category, fileName, mimeType, bytes } = input;

  if (!DOCUMENT_CATEGORIES.includes(category)) {
    throw new DocumentError('Choose a valid document type.');
  }
  const name = fileName.trim();
  if (!name) throw new DocumentError('A file is required.');
  if (bytes.length === 0) throw new DocumentError('The file is empty.');
  if (bytes.length > MAX_DOCUMENT_BYTES) {
    throw new DocumentError('File is too large (max 10 MB).');
  }
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new DocumentError('Unsupported file type. Upload a PDF, PNG, or JPEG.');
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { status: true },
  });
  if (!project) throw new DocumentError('Project not found.');
  if (category === 'Warranty' && !isWarrantyUnlocked(project.status as ProjectStatusValue)) {
    throw new DocumentError('Warranty documents can only be uploaded once the project is Completed.');
  }

  const storageKey = randomUUID();
  await documentStorage.put(storageKey, bytes, mimeType);

  try {
    return await prisma.$transaction(async (tx) => {
      // Re-assert the Warranty gate inside the txn against a live status read,
      // so a concurrent revert can't slip a Warranty upload through.
      if (category === 'Warranty') {
        const fresh = await tx.project.findUnique({
          where: { id: projectId },
          select: { status: true },
        });
        if (!fresh) throw new DocumentError('Project not found.');
        if (!isWarrantyUnlocked(fresh.status as ProjectStatusValue)) {
          throw new DocumentError('Warranty documents can only be uploaded once the project is Completed.');
        }
      }
      const created = await tx.projectDocument.create({
        data: {
          projectId,
          category,
          fileName: name,
          mimeType,
          sizeBytes: bytes.length,
          storageKey,
          uploadedBy: actorId ?? null,
        },
        select: {
          id: true,
          category: true,
          fileName: true,
          mimeType: true,
          sizeBytes: true,
          createdAt: true,
        },
      });
      await recordActivity(tx, {
        actorId,
        action: 'document.upload',
        entityType: 'Project',
        entityId: projectId,
        detail: { documentId: created.id, category, fileName: name },
      });
      return created;
    });
  } catch (err) {
    await documentStorage.remove(storageKey);
    throw err;
  }
}

export interface DocumentBlob {
  fileName: string;
  mimeType: string;
  bytes: Buffer;
}

/** Fetch a document's bytes for download (FR-24). Null when the row is gone. */
export async function getProjectDocumentBlob(id: string): Promise<DocumentBlob | null> {
  const row = await prisma.projectDocument.findUnique({
    where: { id },
    select: { fileName: true, mimeType: true, storageKey: true },
  });
  if (!row) return null;
  const bytes = await documentStorage.get(row.storageKey);
  return { fileName: row.fileName, mimeType: row.mimeType, bytes };
}

/**
 * Delete a document (FR-24) — removes the row, records the activity, then removes
 * the blob. Retained documents are never auto-deleted by a status change; only an
 * explicit delete removes one.
 */
export async function deleteProjectDocument(
  id: string,
  actorId?: string | null,
): Promise<void> {
  const row = await prisma.projectDocument.findUnique({
    where: { id },
    select: { projectId: true, storageKey: true, category: true, fileName: true },
  });
  if (!row) throw new DocumentError('Document not found.');

  await prisma.$transaction(async (tx) => {
    await tx.projectDocument.delete({ where: { id } });
    await recordActivity(tx, {
      actorId,
      action: 'document.delete',
      entityType: 'Project',
      entityId: row.projectId,
      detail: { documentId: id, category: row.category, fileName: row.fileName },
    });
  });
  await documentStorage.remove(row.storageKey);
}
