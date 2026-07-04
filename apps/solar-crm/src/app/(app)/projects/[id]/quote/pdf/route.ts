import { NextResponse } from 'next/server';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import { getProjectQuote } from '@/modules/projects/project-quote.service';
import { buildQuotePdf } from '@/lib/pdf/quote';

/**
 * Download a client-facing commercial offer (.pdf) for a project (FR-8). Same data
 * and RBAC gate (`projects:read`) as the Excel export at `../quote`, rendered as a
 * printable PDF served as an attachment.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireRole('projects', 'read');
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: 'Not authorized.' }, { status: 403 });
    }
    throw err;
  }

  const { id } = await params;
  const quote = await getProjectQuote(id);
  if (!quote) {
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }

  const bytes = await buildQuotePdf(quote);

  const slug = quote.clientName.replace(/[^\x20-\x7e]/g, '_').replace(/["/]/g, '').trim() || 'project';
  const fileName = `offer-${slug}.pdf`;
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Content-Length': String(bytes.length),
    },
  });
}
