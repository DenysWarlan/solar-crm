import { NextResponse } from 'next/server';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import { getProjectDocumentBlob } from '@/modules/documents/documents.service';

/**
 * Stream a project document's bytes for download (FR-24). Gated on
 * `documents:read`; the blob is fetched through the swappable storage backend.
 * Served as an attachment with the original filename and stored MIME type.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string; docId: string }> },
) {
  try {
    await requireRole('documents', 'read');
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: 'Not authorized.' }, { status: 403 });
    }
    throw err;
  }

  const { docId } = await params;
  const blob = await getProjectDocumentBlob(docId);
  if (!blob) {
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }

  const asciiName = blob.fileName.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
  return new NextResponse(new Uint8Array(blob.bytes), {
    status: 200,
    headers: {
      'Content-Type': blob.mimeType,
      'Content-Disposition': `attachment; filename="${asciiName}"`,
      'Content-Length': String(blob.bytes.length),
    },
  });
}
