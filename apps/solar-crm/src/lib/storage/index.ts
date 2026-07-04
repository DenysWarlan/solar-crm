/**
 * Swappable document-blob storage (FR-24, AD-2). The service layer stores and
 * retrieves file bytes exclusively through the `DocumentStorage` interface, so
 * the backend can be swapped (local disk today, S3/GCS later) without touching
 * the domain service. This module is Prisma-free.
 *
 * The default backend writes to a local directory (`DOC_STORAGE_DIR`, falling
 * back to `.data/documents` under the app cwd). Keys are opaque UUIDs supplied by
 * the caller; a key maps 1:1 to a stored blob.
 */
import { mkdir, readFile, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';

export interface DocumentStorage {
  put(key: string, bytes: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}

/** Reject keys that could escape the storage root (defense in depth). */
function safeKey(key: string): string {
  if (!/^[A-Za-z0-9._-]+$/.test(key)) {
    throw new Error('Invalid storage key.');
  }
  return key;
}

class LocalDiskStorage implements DocumentStorage {
  constructor(private readonly baseDir: string) {}

  private pathFor(key: string): string {
    return path.join(this.baseDir, safeKey(key));
  }

  async put(key: string, bytes: Buffer): Promise<void> {
    await mkdir(this.baseDir, { recursive: true });
    await writeFile(this.pathFor(key), bytes);
  }

  async get(key: string): Promise<Buffer> {
    return readFile(this.pathFor(key));
  }

  async remove(key: string): Promise<void> {
    // Idempotent: a missing file is already in the desired state.
    await unlink(this.pathFor(key)).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== 'ENOENT') throw err;
    });
  }
}

const baseDir = process.env.DOC_STORAGE_DIR
  ? path.resolve(process.env.DOC_STORAGE_DIR)
  : path.join(process.cwd(), '.data', 'documents');

/** The active storage backend — swap this binding to change backends. */
export const documentStorage: DocumentStorage = new LocalDiskStorage(baseDir);
