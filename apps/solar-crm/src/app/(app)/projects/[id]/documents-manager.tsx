'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Download, FileText, Lock, Trash2, Upload } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  uploadDocumentAction,
  deleteDocumentAction,
  type DocumentActionResult,
} from './documents-actions';

type Category = 'Quotation' | 'Contract' | 'Invoice' | 'Warranty';

const CATEGORIES: Category[] = ['Quotation', 'Contract', 'Invoice', 'Warranty'];

interface Doc {
  id: string;
  category: Category;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string | Date;
}

interface Props {
  projectId: string;
  documents: Doc[];
  warrantyUnlocked: boolean;
  canUpload: boolean;
  canDelete: boolean;
}

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ProjectDocumentsManager({
  projectId,
  documents,
  warrantyUnlocked,
  canUpload,
  canDelete,
}: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<Category>('Quotation');
  const fileRef = useRef<HTMLInputElement>(null);

  function run(fn: () => Promise<DocumentActionResult>, onOk?: () => void) {
    setError(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        setError(res.error ?? 'Something went wrong.');
        return;
      }
      onOk?.();
      router.refresh();
    });
  }

  function onUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError('Choose a file to upload.');
      return;
    }
    if (category === 'Warranty' && !warrantyUnlocked) {
      setError('Warranty documents can only be uploaded once the project is Completed.');
      return;
    }
    const fd = new FormData();
    fd.set('projectId', projectId);
    fd.set('category', category);
    fd.set('file', file);
    run(
      () => uploadDocumentAction(fd),
      () => {
        if (fileRef.current) fileRef.current.value = '';
      },
    );
  }

  return (
    <div className="space-y-5">
      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      ) : null}

      {canUpload ? (
        <form
          onSubmit={onUpload}
          className="flex flex-wrap items-end gap-2 rounded-md border border-border p-3"
        >
          <div className="space-y-1">
            <label htmlFor="doc-category" className="block text-xs font-medium text-muted-foreground">
              Type
            </label>
            <select
              id="doc-category"
              value={category}
              disabled={pending}
              onChange={(e) => setCategory(e.target.value as Category)}
              className="h-9 rounded-md border border-input bg-background px-2 text-sm"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c} disabled={c === 'Warranty' && !warrantyUnlocked}>
                  {c}
                  {c === 'Warranty' && !warrantyUnlocked ? ' (locked)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="doc-file" className="block text-xs font-medium text-muted-foreground">
              File (PDF, PNG, JPEG · max 10 MB)
            </label>
            <input
              id="doc-file"
              ref={fileRef}
              type="file"
              accept="application/pdf,image/png,image/jpeg"
              disabled={pending}
              className="h-9 rounded-md border border-input bg-background px-2 py-1 text-sm file:mr-2 file:rounded file:border-0 file:bg-secondary file:px-2 file:py-1 file:text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={pending}
            className="inline-flex h-9 items-center gap-1 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Upload
          </button>
        </form>
      ) : null}

      {!warrantyUnlocked ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          The Warranty slot unlocks when the project reaches Completed. Existing documents are always retained.
        </p>
      ) : null}

      <div className="space-y-4">
        {CATEGORIES.map((cat) => {
          const docs = documents.filter((d) => d.category === cat);
          return (
            <section key={cat} className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {cat}
                {cat === 'Warranty' && !warrantyUnlocked ? (
                  <Lock className="h-3 w-3" aria-hidden="true" />
                ) : null}
              </h3>
              {docs.length === 0 ? (
                <p className="text-sm text-muted-foreground">None.</p>
              ) : (
                <ul className="divide-y divide-border rounded-md border border-border">
                  {docs.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-3 px-3 py-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{d.fileName}</p>
                          <p className="text-xs text-muted-foreground">{fmtSize(d.sizeBytes)}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <a
                          href={`/projects/${projectId}/documents/${d.id}`}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-2 text-xs hover:bg-muted"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          Download
                        </a>
                        {canDelete ? (
                          <button
                            type="button"
                            aria-label={`Delete ${d.fileName}`}
                            disabled={pending}
                            onClick={() => run(() => deleteDocumentAction(projectId, d.id))}
                            className={cn(
                              'inline-flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-muted disabled:opacity-50',
                            )}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
