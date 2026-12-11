// Staff request (Dec 11 2026): files a customer emails to the store mailbox open straight from the reply desk.
// Until now the desk only named them ("[File attached: …. Open the email in the store mailbox to see it.]"), and
// support staff have no mailbox login. Nothing is copied or stored: when a staff member clicks a file, the store
// reads that one attachment from the mailbox provider (GET only) and hands it to their browser.
//
// Only a file of an email the desk filed under that very request can be opened: the email's identifier comes from the
// request itself (data.mailbox.messageIds) or from one of its incoming messages, never from the link.
import { accessToken, customerFilesOf, fileName } from './mailbox-reader';
export { splitAttachmentNote } from './reply-composer';

type Env = { DB: D1Database; MAILBOX_GOOGLE_CLIENT_ID?: string; MAILBOX_GOOGLE_CLIENT_SECRET?: string; MAILBOX_GOOGLE_REFRESH_TOKEN?: string };
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages';
const UUID = /^[a-f0-9-]{36}$/, ID = /^[A-Za-z0-9_-]{1,64}$/;
export const MAX_FILE_BYTES = 30 * 1024 * 1024;
export class AttachmentError extends Error { constructor(message: string, public status = 404) { super(message); } }

/** Pictures and PDFs open in the browser. Anything else downloads, so nothing a stranger sent runs on this site. */
const INLINE = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf']);
export const opensInBrowser = (type: string) => INLINE.has(type);

/** The mailbox identifiers of the emails the desk filed under one request, item by item. */
async function emailsOf(env: Env, requestId: string, item: string): Promise<string[]> {
  if (item === 'original:' + requestId) {
    const row = await env.DB.prepare("SELECT json_extract(CASE WHEN json_valid(data) THEN data ELSE '{}' END,'$.mailbox.messageIds') ids FROM requests WHERE id=?").bind(requestId).first<{ ids: string | null }>();
    try { const ids = JSON.parse(row?.ids || '[]'); return Array.isArray(ids) ? ids.filter((id: unknown): id is string => typeof id === 'string' && ID.test(id)).slice(0, 10) : []; } catch { return []; }
  }
  const row = await env.DB.prepare("SELECT provider_message_id id FROM request_reply_messages WHERE id=? AND request_id=? AND direction='incoming'").bind(item, requestId).first<{ id: string | null }>();
  return row?.id && ID.test(row.id) ? [row.id] : [];
}

function bytesOf(data: string): Uint8Array {
  const binary = atob(data.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** One file a customer emailed, read from the mailbox on demand. */
export async function readRequestAttachment(env: Env, input: { request: unknown; item: unknown; name: unknown; n: unknown }, send: typeof fetch = fetch): Promise<{ bytes: Uint8Array; name: string; type: string }> {
  const requestId = typeof input.request === 'string' && UUID.test(input.request) ? input.request : '';
  const item = typeof input.item === 'string' && input.item.length <= 100 ? input.item : '';
  const name = typeof input.name === 'string' ? fileName(input.name) : '';
  const n = Number.isSafeInteger(Number(input.n)) ? Number(input.n) : -1;
  if (!requestId || !item || !name) throw new AttachmentError('That file link is not complete. Refresh the reply desk and try again.', 400);
  const emails = await emailsOf(env, requestId, item);
  if (!emails.length) throw new AttachmentError('This message did not come from the store mailbox, so there is no file to open.');
  const key = await accessToken(env, send);
  if (!key.token) throw new AttachmentError('The store cannot reach its mailbox right now. Try again in a few minutes.', 503);
  const get = async (url: string) => {
    try {
      const response = await send(url, { method: 'GET', headers: { Authorization: 'Bearer ' + key.token, Accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(30000) });
      return { status: response.status, body: await response.json().catch(() => null) as any };
    } catch { return { status: 0, body: null }; }
  };
  for (const email of emails) {
    const message = await get(GMAIL + '/' + email + '?format=full');
    if (message.status === 404) continue;
    if (message.status !== 200 || !message.body) throw new AttachmentError('The mailbox did not answer. Try again in a minute.', 502);
    const files = customerFilesOf(message.body.payload);
    const file = files[n]?.name === name ? files[n] : files.find(f => f.name === name);
    if (!file) continue;
    let data = file.data;
    if (!data && file.attachmentId) {
      const got = await get(GMAIL + '/' + email + '/attachments/' + encodeURIComponent(file.attachmentId));
      if (got.status !== 200 || typeof got.body?.data !== 'string') throw new AttachmentError('The mailbox did not send the file. Try again in a minute.', 502);
      data = got.body.data;
    }
    if (!data) break;
    if (data.length > MAX_FILE_BYTES * 1.4) throw new AttachmentError('That file is too large to open here.', 413);
    return { bytes: bytesOf(data), name: file.name, type: file.mimeType };
  }
  throw new AttachmentError('That file is no longer in the store mailbox.');
}
