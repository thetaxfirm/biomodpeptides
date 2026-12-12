// Staff request (Dec 11 2026): files a customer emails to the store mailbox open straight from the reply desk.
// Until now the desk only named them ("[File attached: …. Open the email in the store mailbox to see it.]"), and
// support staff have no mailbox login. Nothing is copied or stored: when a staff member clicks a file, the store
// reads that one attachment from the mailbox provider (GET only) and hands it to their browser.
//
// Only a file of an email the desk filed under that very request can be opened: the email's identifier comes from the
// request itself (data.mailbox.messageIds) or from one of its incoming messages, never from the link.
//
// Dec 11 2026, later the same day: an email the desk holds without that note has files too. A computer's mailbox import
// still files some emails before the store's own reader gets to them, and it writes no note, so a supplier's reply with
// lab reports and a price sheet showed no files at all. listRequestFiles (below) lets the desk ask which files came
// with such an email, so every mailbox email on the desk shows its files, whoever filed it.
import { accessToken, customerFilesOf, fileName } from './mailbox-reader';
import { splitAttachmentNote } from './reply-composer';
export { splitAttachmentNote };

type Env = { DB: D1Database; MAILBOX_GOOGLE_CLIENT_ID?: string; MAILBOX_GOOGLE_CLIENT_SECRET?: string; MAILBOX_GOOGLE_REFRESH_TOKEN?: string };
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages';
const UUID = /^[a-f0-9-]{36}$/, ID = /^[A-Za-z0-9_-]{1,64}$/;
export const MAX_FILE_BYTES = 30 * 1024 * 1024;
export class AttachmentError extends Error { constructor(message: string, public status = 404) { super(message); } }

/** Pictures and PDFs open in the browser. Anything else downloads, so nothing a stranger sent runs on this site. */
const INLINE = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf']);
export const opensInBrowser = (type: string) => INLINE.has(type);

/** The mailbox identifiers saved with a request (a list written as text). */
function idsOf(saved: string | null | undefined): string[] {
  try { const ids = JSON.parse(saved || '[]'); return Array.isArray(ids) ? ids.filter((id: unknown): id is string => typeof id === 'string' && ID.test(id)).slice(0, 10) : []; } catch { return []; }
}

/** The mailbox identifiers of the emails the desk filed under one request, item by item. */
async function emailsOf(env: Env, requestId: string, item: string): Promise<string[]> {
  if (item === 'original:' + requestId) {
    const row = await env.DB.prepare("SELECT json_extract(CASE WHEN json_valid(data) THEN data ELSE '{}' END,'$.mailbox.messageIds') ids FROM requests WHERE id=?").bind(requestId).first<{ ids: string | null }>();
    return idsOf(row?.ids);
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

/** How many mailbox emails one listing may read. A conversation is a handful of emails, and each read is one call. */
export const MAX_LISTED_EMAILS = 8;
/** How many requests one listing may cover: the open conversation and the same customer's other requests shown in it. */
export const MAX_LISTED_REQUESTS = 5;

/**
 * The files that came with the mailbox emails of these requests whose saved text does not name them.
 *
 * The store's own mailbox reader names an email's files in a note under its text, and the desk shows those as links.
 * An email that a computer's mailbox import filed has no such note, so the desk asks here when a conversation is
 * opened. Only emails without a note are read from the mailbox (GET only), at most MAX_LISTED_EMAILS in one call.
 * Nothing is copied or stored. The answer is file names by desk item ('original:<request id>' or the message's own
 * id), which is exactly what readRequestAttachment takes to open one of them.
 */
export async function listRequestFiles(env: Env, input: { requests: unknown }, send: typeof fetch = fetch): Promise<Record<string, string[]>> {
  const asked = Array.isArray(input.requests) ? input.requests : [];
  const requestIds = [...new Set(asked.filter((id): id is string => typeof id === 'string' && UUID.test(id)))].slice(0, MAX_LISTED_REQUESTS);
  if (!requestIds.length) throw new AttachmentError('That request is not complete. Refresh the reply desk and try again.', 400);
  const unnamed = (text: unknown) => !splitAttachmentNote(typeof text === 'string' ? text : '').files.length;
  const wanted: { item: string; emails: string[] }[] = [];
  for (const requestId of requestIds) {
    const row = await env.DB.prepare("SELECT json_extract(CASE WHEN json_valid(data) THEN data ELSE '{}' END,'$.message') message,json_extract(CASE WHEN json_valid(data) THEN data ELSE '{}' END,'$.mailbox.messageIds') ids FROM requests WHERE id=?").bind(requestId).first<{ message: string | null; ids: string | null }>();
    if (!row) continue;
    const own = idsOf(row.ids);
    if (own.length && unnamed(row.message)) wanted.push({ item: 'original:' + requestId, emails: own });
    const later = (await env.DB.prepare("SELECT id,body,provider_message_id email FROM request_reply_messages WHERE request_id=? AND direction='incoming' ORDER BY created DESC LIMIT 20").bind(requestId).all<{ id: string; body: string | null; email: string | null }>()).results || [];
    for (const message of later) if (message.email && ID.test(message.email) && unnamed(message.body)) wanted.push({ item: message.id, emails: [message.email] });
  }
  // Every email already names its files, or none came from the mailbox: nothing to ask the mailbox.
  if (!wanted.length) return {};
  const key = await accessToken(env, send);
  if (!key.token) throw new AttachmentError('The store cannot reach its mailbox right now. Try again in a few minutes.', 503);
  const files: Record<string, string[]> = {};
  let reads = 0;
  for (const { item, emails } of wanted) {
    const names: string[] = [];
    for (const email of emails) {
      if (reads >= MAX_LISTED_EMAILS) break;
      reads++;
      let payload: unknown = null;
      try {
        const response = await send(GMAIL + '/' + email + '?format=full', { method: 'GET', headers: { Authorization: 'Bearer ' + key.token, Accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(15000) });
        // An email that is gone from the mailbox, or one read that fails, leaves that email without links. The rest still list.
        if (response.status !== 200) continue;
        payload = ((await response.json().catch(() => null)) as { payload?: unknown } | null)?.payload ?? null;
      } catch { continue; }
      for (const file of customerFilesOf(payload)) if (!names.includes(file.name) && names.length < 20) names.push(file.name);
    }
    if (names.length) files[item] = names;
  }
  return files;
}
