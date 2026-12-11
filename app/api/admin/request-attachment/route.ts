import { NextRequest, NextResponse } from 'next/server';
import { rateLimit, requireStaff } from '@/lib/auth';
import { runtime } from '@/lib/runtime';
import { AttachmentError, opensInBrowser, readRequestAttachment } from '@/lib/request-attachments';
export const dynamic = 'force-dynamic';
const j = (value: unknown, status = 200) => NextResponse.json(value, { status, headers: { 'Cache-Control': 'private, no-store' } });
// A file a customer emailed to the store mailbox, opened from the reply desk (staff with request access only).
// ?request=<request id>&item=<desk message id>&name=<file name>&n=<position in the note>
export async function GET(req: NextRequest) {
  let actor;
  try { actor = await requireStaff('requests:write'); } catch { return j({ error: 'Customer request access required.' }, 403); }
  try {
    await rateLimit('request-attachment:' + actor.email, 60);
    const q = req.nextUrl.searchParams;
    const file = await readRequestAttachment(runtime() as never, { request: q.get('request'), item: q.get('item'), name: q.get('name'), n: q.get('n') });
    const inline = opensInBrowser(file.type);
    const safe = file.name.replace(/[^A-Za-z0-9 ._()\-]/g, '_');
    return new NextResponse(file.bytes as unknown as BodyInit, { headers: {
      'Content-Type': inline ? file.type : 'application/octet-stream', 'Content-Length': String(file.bytes.byteLength),
      'Content-Disposition': (inline ? 'inline' : 'attachment') + '; filename="' + safe + '"; filename*=UTF-8\'\'' + encodeURIComponent(file.name),
      'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer',
    } });
  } catch (e) {
    if (e instanceof AttachmentError) return j({ error: e.message }, e.status);
    return j({ error: e instanceof Error && /Too many requests/.test(e.message) ? e.message : 'That file could not be opened. Try again.' }, 500);
  }
}
