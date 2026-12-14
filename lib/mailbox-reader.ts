// Owner request (Dec 4 2026): no computer has to be on for a customer email to reach the reply desk. While
// settings.mailbox_read_v1.mode is 'store', the store reads its own contact mailbox every five minutes. What a
// customer wrote is filed through the same door a computer's mailbox bridge uses (lib/request-mailbox.ts), and a
// request is marked answered when a person replied straight from the mailbox (lib/request-external.ts). Both doors
// recognise an email the other reader already brought in, so the two readers can run side by side. Owner, Dec 11
// 2026: the store files every customer email itself, so an email a computer hands over is read from the mailbox
// and filed here too (fileHandedOver, at the end of this file). Dec 13 2026: and an email this file's rules leave
// off the desk stays off it when a computer hands it over.
//
// It only reads. The mailbox key is used for one token exchange and for GET requests to the mailbox provider's
// message list and single-message endpoints (and, when a staff member opens a customer's file on the reply desk,
// the attachment endpoint: lib/request-attachments.ts), and for nothing else: it never sends, labels, moves or deletes mail,
// and it never emails a customer. What it keeps is its run state and the identifiers of messages it has handled
// (drizzle/0047_mailbox_reader.sql): no addresses, no subjects, no message text.
//
// A missing or unreadable setting keeps it off, and while it is off this file does one settings read and stops.
import { coaEmail } from './coa-delivery';
import { recordMailboxReplies } from './request-external';
import { MAILBOX, MESSAGE_MAX, OWN_ADDRESSES, ownWords, recordMailboxInquiries } from './request-mailbox';
import { sendTelegramText } from './telegram';

type Env = { DB: D1Database; STORE_ADMIN_EMAILS?: string; MAILBOX_GOOGLE_CLIENT_ID?: string; MAILBOX_GOOGLE_CLIENT_SECRET?: string; MAILBOX_GOOGLE_REFRESH_TOKEN?: string };
export type ReaderDeps = { fetch?: typeof fetch; now?: () => number; alert?: (text: string) => Promise<unknown> };
/** Counts only. `waiting` is listed mail not handled yet; `stuck` is the part of it that has failed three times. */
export type ReaderRun = { ran: boolean; error: string | null; listed: number; read: number; saved: number; joined: number; answered: number; skipped: number; waiting: number; stuck: number };

export const MAILBOX_READ_SETTING = 'mailbox_read_v1';
const READER = 'Store mailbox reader';
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages';
const TOKEN = 'https://oauth2.googleapis.com/token';
const MINUTE = 60000, HOUR = 3600000, DAY = 86400000;
// Every run looks this far behind its bookmark again. Mail it has already handled is skipped by identifier, so the
// overlap costs one list call and makes a late-indexed message impossible to miss.
const OVERLAP = 6 * HOUR;
const START_MARGIN = 10 * MINUTE;
// Never look further back than this, even after a long outage. The desk door takes mail up to 14 days old.
const CEILING = 15 * DAY;
const PAGE = 500, PAGES = 10;
// Messages read in one run, and how many at a time. New mail is a handful a day; the cap bounds a backlog.
const PER_RUN = 12, TOGETHER = 4;
const STUCK_AFTER = 3;
const ALERT_AFTER = 30 * MINUTE;
const TEXT_MAX = 20000, PART_MAX = 400000, RICH_MAX = 600000;
const RETRY = 'retry';
const ID = /^[A-Za-z0-9_-]{1,64}$/, UUID = /^[a-f0-9-]{36}$/;
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const DOMAIN = '@' + MAILBOX.split('@')[1];
/** The store's own addresses and anything else on the store's own domain: never a customer, and never a mail loop. */
const own = (email: string) => OWN_ADDRESSES.has(email) || email.endsWith(DOMAIN);

type State = { started: number; since: number; checked: number | null; attempted: number | null; alerted: number | null; error: string | null; summary: string };
type Seen = { message_id: string; outcome: string; attempts: number; updated: number };
type Part = { mimeType?: unknown; filename?: unknown; headers?: unknown; body?: { size?: unknown; data?: unknown }; parts?: unknown };
type Message = { id?: unknown; threadId?: unknown; labelIds?: unknown; snippet?: unknown; internalDate?: unknown; payload?: Part };
type Got = { status: number; body: any };
type Head = Map<string, string[]>;

/** The switch. `since` is the moment it was turned on: mail received before it is left to whoever read the mailbox until then. */
export async function storeReadsMailbox(env: { DB: D1Database }): Promise<{ on: boolean; since: number | null }> {
  try {
    const row = await env.DB.prepare('SELECT value FROM settings WHERE key=?').bind(MAILBOX_READ_SETTING).first<{ value: string }>();
    const value = row ? JSON.parse(row.value) : null;
    if (value?.mode !== 'store') return { on: false, since: null };
    return { on: true, since: Number.isSafeInteger(value.since) && value.since > 0 ? value.since : null };
  } catch { return { on: false, since: null }; }
}

/** What the reply desk shows: whether the store reads the mailbox, when it last managed to, and how many emails it could not bring in. */
export async function mailboxReaderStatus(env: { DB: D1Database }, now: number = Date.now()): Promise<{ reads: boolean; checked: number | null; stuck: number }> {
  try {
    const mode = await storeReadsMailbox(env);
    if (!mode.on) return { reads: false, checked: null, stuck: 0 };
    // A switch-on moment that has not come yet says nothing about when the mailbox was read.
    const since = mode.since != null && mode.since <= now ? mode.since : null;
    const state = await env.DB.prepare('SELECT started,checked,summary FROM mailbox_reader_state WHERE id=1').first<{ started: number; checked: number | null; summary: string }>();
    // Turned on again since the saved state: that state describes the earlier time, until the next run replaces it.
    if (!state || (since != null && since > state.started)) return { reads: true, checked: since, stuck: 0 };
    let stuck = 0;
    try { stuck = Math.max(0, Math.trunc(Number(JSON.parse(state.summary)?.stuck) || 0)); } catch { stuck = 0; }
    return { reads: true, checked: state.checked ?? state.started, stuck };
  } catch { return { reads: false, checked: null, stuck: 0 }; }
}

// ---------------------------------------------------------------------------------------------------------------
// Reading one email. Everything below this line up to the run itself is pure: no network, no database.

const NAMED = new Map<string, string>([['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', "'"], ['nbsp', ' '], ['ndash', '–'], ['mdash', '—'], ['hellip', '…'], ['rsquo', '’'], ['lsquo', '‘'], ['rdquo', '”'], ['ldquo', '“'], ['copy', '©'], ['reg', '®'], ['trade', '™'], ['bull', '•'], ['middot', '·'], ['euro', '€'], ['pound', '£'], ['zwnj', ''], ['zwj', ''], ['shy', '']]);
export const decodeEntities = (value: string) => value.replace(/&(#[xX][0-9a-fA-F]{1,6}|#[0-9]{1,7}|[a-zA-Z][a-zA-Z0-9]{1,9});/g, (whole, body: string) => {
  if (body[0] !== '#') return NAMED.get(body) ?? NAMED.get(body.toLowerCase()) ?? whole;
  const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
  return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : ' ';
});

const RAW_TEXT = new Set(['style', 'script', 'title']);
const BREAKS = new Set(['div', 'tr', 'li', 'ul', 'ol', 'table', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'article', 'header', 'footer', 'hr', 'pre', 'address', 'dl', 'dt', 'dd', 'center', 'form']);
/** Where an element that holds no readable text ends. One forward pass; an element that never closes takes the rest. */
function afterClose(html: string, name: string, from: number): number {
  for (let at = html.indexOf('</', from); at >= 0; at = html.indexOf('</', at + 2)) {
    if (html.slice(at + 2, at + 2 + name.length).toLowerCase() !== name) continue;
    const close = html.indexOf('>', at);
    return close < 0 ? html.length : close + 1;
  }
  return html.length;
}
/**
 * An HTML email as plain lines. Quoted earlier mail (blockquote) comes out as "> " lines, so the part a person
 * wrote can be told from what they quoted. One forward pass over the text: every search starts where the last one
 * ended, so a hostile email cannot make it slow. Never throws.
 */
export function htmlToText(html: string): string {
  const lines: string[] = [], end = html.length;
  let line = '', depth = 0, i = 0, gt = -1;
  const flush = (paragraph: boolean) => {
    const text = line.replace(/\s+/g, ' ').trim();
    line = '';
    if (text) lines.push((depth > 0 ? '> ' : '') + text);
    else if (paragraph && lines.length && lines[lines.length - 1] !== '') lines.push('');
  };
  while (i < end) {
    const lt = html.indexOf('<', i);
    if (lt < 0) { line += decodeEntities(html.slice(i)); break; }
    if (lt > i) line += decodeEntities(html.slice(i, lt));
    if (html.startsWith('<!--', lt)) { const close = html.indexOf('-->', lt + 4); i = close < 0 ? end : close + 3; continue; }
    if (gt <= lt) gt = html.indexOf('>', lt + 1);
    if (gt < 0) { line += decodeEntities(html.slice(lt)); break; }
    const tag = /^(\/?)([a-zA-Z][a-zA-Z0-9]*)/.exec(html.slice(lt + 1, Math.min(gt, lt + 40)));
    if (!tag) {
      // A declaration is dropped. Any other "<" is just a character somebody typed.
      const next = html[lt + 1];
      if (next === '!' || next === '?') i = gt + 1; else { line += '<'; i = lt + 1; }
      continue;
    }
    const closing = tag[1] === '/', name = tag[2].toLowerCase();
    i = gt + 1;
    if (!closing && RAW_TEXT.has(name)) { i = afterClose(html, name, i); continue; }
    if (name === 'br' || name === 'p') flush(true);
    else if (name === 'blockquote') { flush(false); depth = Math.max(0, depth + (closing ? -1 : 1)); }
    else if (name === 'td' || name === 'th') line += ' ';
    else if (BREAKS.has(name)) flush(false);
  }
  flush(false);
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// The second half of the Windows Latin table, for a runtime that does not know that label.
const CP1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
export function latin1(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) { const byte = bytes[i]; out += byte >= 0x80 && byte <= 0x9f ? CP1252[byte - 0x80] : String.fromCharCode(byte); }
  return out;
}
function decodeBytes(bytes: Uint8Array, charset: string): string {
  try { return new TextDecoder(charset).decode(bytes); } catch { /* a label this runtime does not know */ }
  return /^(?:iso-8859-1|iso8859-1|latin1|us-ascii|ascii|windows-1252|cp1252)$/.test(charset) ? latin1(bytes) : new TextDecoder().decode(bytes);
}
function charsetOf(part: Part): string {
  const header = (Array.isArray(part.headers) ? part.headers : []).find(item => typeof item?.name === 'string' && item.name.toLowerCase() === 'content-type');
  const match = typeof header?.value === 'string' ? /charset\s*=\s*"?([A-Za-z0-9._:-]{1,40})/i.exec(header.value.slice(0, 500)) : null;
  return match ? match[1].toLowerCase() : 'utf-8';
}
/** One body part's text. Long parts are read up to a fixed size; a part that cannot be read is empty. */
function decodePart(data: string, charset: string): string {
  try {
    let encoded = data.slice(0, PART_MAX).replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
    encoded = encoded.slice(0, encoded.length - (encoded.length % 4 === 1 ? 1 : 0));
    const binary = atob(encoded), bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return decodeBytes(bytes, charset);
  } catch { return ''; }
}
export const fileName = (value: string) => value.replace(CONTROL, ' ').replace(/[\[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
// A small picture is a logo in somebody's signature, not something the customer sent on purpose.
const customerFile = (type: string, part: Part) => !(type.startsWith('image/') && (Number(part.body?.size) || 0) < 15000);
export type MailFile = { name: string; mimeType: string; attachmentId: string; data: string };
/** The files a customer sent with an email, in the order the desk names them, with what is needed to fetch each one. */
export function customerFilesOf(payload: unknown): MailFile[] {
  const files: MailFile[] = [], names = new Set<string>();
  let parts = 0;
  const walk = (part: Part | undefined, depth: number) => {
    if (!part || typeof part !== 'object' || depth > 12 || ++parts > 200 || files.length >= 20) return;
    const type = typeof part.mimeType === 'string' ? part.mimeType.toLowerCase() : '';
    const name = typeof part.filename === 'string' ? fileName(part.filename) : '';
    if (name) {
      const body = part.body as { attachmentId?: unknown; data?: unknown } | undefined;
      if (customerFile(type, part) && !names.has(name)) {
        names.add(name);
        files.push({ name, mimeType: type, attachmentId: typeof body?.attachmentId === 'string' ? body.attachmentId : '', data: typeof body?.data === 'string' ? body.data : '' });
      }
      return;
    }
    if (Array.isArray(part.parts)) for (const child of part.parts) walk(child as Part, depth + 1);
  };
  walk(payload as Part, 0);
  return files;
}
/** The readable text of an email and the names of the files that came with it. */
function contentOf(message: Message): { text: string; files: string[] } {
  const plain: string[] = [], rich: string[] = [], files: string[] = [];
  let parts = 0, plainRoom = 3 * TEXT_MAX, richRoom = RICH_MAX;
  const walk = (part: Part | undefined, depth: number) => {
    if (!part || typeof part !== 'object' || depth > 12 || ++parts > 200) return;
    const type = typeof part.mimeType === 'string' ? part.mimeType.toLowerCase() : '';
    const name = typeof part.filename === 'string' ? fileName(part.filename) : '';
    if (name) {
      if (customerFile(type, part) && files.length < 20) files.push(name);
      return;
    }
    if (Array.isArray(part.parts)) { for (const child of part.parts) walk(child as Part, depth + 1); return; }
    const data = typeof part.body?.data === 'string' ? part.body.data : '';
    if (!data) return;
    if (type === 'text/plain' && plainRoom > 0) { const text = decodePart(data, charsetOf(part)); plainRoom -= text.length; plain.push(text); }
    else if (type === 'text/html' && richRoom > 0) { const html = decodePart(data, charsetOf(part)); richRoom -= html.length; rich.push(html); }
  };
  walk(message.payload, 0);
  let text = plain.join('\n').trim();
  if (!text && rich.length) text = htmlToText(rich.join('\n'));
  if (!text && typeof message.snippet === 'string') text = decodeEntities(message.snippet).trim();
  return { text: text.slice(0, TEXT_MAX), files };
}

const QUOTED_ONLY = '(This email adds no new text. It quotes an earlier message.)', NO_TEXT = '(This email has no text.)';
const FORWARD = /(?:^|\n)[ \t]*(?:-{2,}\s*Forwarded message\s*-{2,}|Begin forwarded message:)/i;
const MARKER_ONLY = /^(?:-{2,}\s*(?:Forwarded|Original) message\s*-{0,}|Begin forwarded message:)?$/i;
/**
 * What the desk shows for one email: the sender's own words, without the earlier mail quoted under them.
 * A reply typed below the quote and a forwarded email keep every line that is not itself a quote, so their text is
 * not thrown away with it. An email with no words of its own still says so, and names the files that came with it:
 * no customer email is dropped for lack of text.
 */
export function customerText(text: string, files: string[] = [], forwarded = false): string {
  const whole = text.replace(/\r\n?/g, '\n').replace(CONTROL, ' ').slice(0, TEXT_MAX)
    // "On <date> <name>" and "wrote:" split over two lines by the sender's mail program are one line. The second
    // line has to end there, so a customer's own sentence that happens to contain the word is left alone.
    .replace(/((?:^|\n)[ \t]*On [^\n]{1,300})\n(?![ \t]*>)([^\n]{0,120}\bwrote:[ \t]*)(?=\n|$)/gi, '$1 $2');
  let words = ownWords(whole);
  if (forwarded || FORWARD.test(whole) || MARKER_ONLY.test(words)) {
    words = whole.split('\n').filter(row => !/^\s*>/.test(row) && !/^\s*On [^\n]{1,300}\bwrote:\s*$/i.test(row)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  if (!words) words = whole.trim() ? QUOTED_ONLY : NO_TEXT;
  const names = [...new Set(files.filter(Boolean))];
  if (!names.length) return words.slice(0, MESSAGE_MAX);
  const one = names.length === 1;
  const note = '[' + (one ? 'File attached: ' : 'Files attached: ') + names.slice(0, 5).join(', ') + (names.length > 5 ? ' and ' + (names.length - 5) + ' more' : '') + '. Open the email in the store mailbox to see ' + (one ? 'it' : 'them') + '.]';
  return words.slice(0, MESSAGE_MAX - note.length - 2).trimEnd() + '\n\n' + note;
}

function headersOf(part: Part | undefined): Head {
  const head: Head = new Map();
  for (const item of Array.isArray(part?.headers) ? part!.headers.slice(0, 300) : []) {
    if (typeof item?.name !== 'string' || typeof item.value !== 'string') continue;
    const name = item.name.toLowerCase(), list = head.get(name);
    if (!list) head.set(name, [item.value.slice(0, 4000)]); else if (list.length < 20) list.push(item.value.slice(0, 4000));
  }
  return head;
}
const first = (head: Head, name: string) => head.get(name)?.[0] ?? '';
const ADDRESS = /[^\s<>@,;:"'()[\]]+@[^\s<>@,;:"'()[\]]+\.[^\s<>@,;:"'()[\]]+/g;
/** Every address in a list of header values. A display name in quotes is not an address, whatever it looks like. */
function addressesIn(values: string[]): string[] {
  const found = new Set<string>();
  for (const value of values) for (const match of value.replace(/"[^"]{0,300}"/g, ' ').match(ADDRESS) || []) { const email = coaEmail(match); if (email) found.add(email); }
  return [...found];
}
/** Who an email is from: the address in angle brackets when there is one, never an address typed into the name. */
function senderOf(value: string): { email: string | null; name: string } {
  const angle = /<([^<>]{0,320})>[^<>]*$/.exec(value);
  const email = coaEmail(angle ? angle[1] : value) || (angle ? null : addressesIn([value])[0] || null);
  const name = (angle ? value.slice(0, angle.index) : '').replace(CONTROL, ' ').replace(/^[\s"']+|[\s"']+$/g, '').replace(/\s+/g, ' ');
  return { email, name };
}
/**
 * Mail no person wrote. 'automated': an automatic answer or a delivery report, never filed. 'bulk': list and
 * marketing mail, filed only when the sender is already a customer.
 */
function machineMail(head: Head, payload: Part | undefined, email: string): 'automated' | 'bulk' | null {
  const auto = first(head, 'auto-submitted').trim().toLowerCase(), precedence = first(head, 'precedence').trim().toLowerCase();
  const local = email.split('@')[0], type = typeof payload?.mimeType === 'string' ? payload.mimeType.toLowerCase() : '';
  if ((auto && !auto.startsWith('no')) || head.has('x-autoreply') || head.has('x-autorespond') || precedence === 'auto_reply' || type === 'multipart/report'
    || /^<\s*>$/.test(first(head, 'return-path').trim()) || local === 'mailer-daemon' || local === 'postmaster') return 'automated';
  if (head.has('list-unsubscribe') || head.has('list-id') || ['bulk', 'junk', 'list'].includes(precedence) || /no[._-]?reply|do[._-]?not[._-]?reply/.test(local)) return 'bulk';
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// The mailbox provider. Two kinds of call only: one token exchange, then GET requests.

export async function accessToken(env: Env, send: typeof fetch): Promise<{ token: string; error: null } | { token: null; error: string }> {
  const id = env.MAILBOX_GOOGLE_CLIENT_ID?.trim(), secret = env.MAILBOX_GOOGLE_CLIENT_SECRET?.trim(), refresh = env.MAILBOX_GOOGLE_REFRESH_TOKEN?.trim();
  if (!id || !secret || !refresh) return { token: null, error: 'no_key' };
  let response: Response;
  try {
    response = await send(TOKEN, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: id, client_secret: secret, refresh_token: refresh, grant_type: 'refresh_token' }).toString(),
      redirect: 'manual', signal: AbortSignal.timeout(10000),
    });
  } catch { return { token: null, error: 'key_unreachable' }; }
  const out = await response.json().catch(() => null) as { access_token?: unknown; error?: unknown } | null;
  if (response.ok && typeof out?.access_token === 'string' && out.access_token) return { token: out.access_token, error: null };
  // 'invalid_grant' is the provider saying the key was withdrawn or has expired. Anything else it refuses is a wrong key.
  if ([400, 401, 403].includes(response.status)) return { token: null, error: out?.error === 'invalid_grant' ? 'key_refused' : 'key_rejected' };
  return { token: null, error: 'key_unreachable' };
}
async function read(url: string, token: string, send: typeof fetch): Promise<Got> {
  try {
    const response = await send(url, { method: 'GET', headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(15000) });
    return { status: response.status, body: await response.json().catch(() => null) };
  } catch { return { status: 0, body: null }; }
}
/** Too many calls for now. The provider says so with 429, or with 403 and a usage-limit reason. */
const limited = (got: Got) => got.status === 429 || (got.status === 403 && /limit|quota|exhausted/i.test(JSON.stringify(got.body?.error ?? '').slice(0, 2000)));
/** The key no longer opens the mailbox. */
const refused = (got: Got) => got.status === 401 || (got.status === 403 && !limited(got));

/** Identifiers of every message received after `after` (seconds), newest first, Spam and Trash included. */
async function listMessages(token: string, send: typeof fetch, after: number): Promise<{ ids: string[]; error: string | null }> {
  const ids: string[] = [], had = new Set<string>();
  let page = '';
  for (let turn = 0; turn < PAGES; turn++) {
    // The plainest filter there is, and the one the owner's own mail tools already use on this mailbox. Drafts and
    // chat records it lists are recognised by their label and left alone.
    const query = new URLSearchParams({ q: 'after:' + after, maxResults: String(PAGE), includeSpamTrash: 'true' });
    if (page) query.set('pageToken', page);
    const got = await read(GMAIL + '?' + query.toString(), token, send);
    if (got.status !== 200 || !got.body || typeof got.body !== 'object') return { ids, error: refused(got) ? 'mailbox_refused' : 'mailbox_unreachable' };
    for (const item of Array.isArray(got.body.messages) ? got.body.messages : []) {
      const id = typeof item?.id === 'string' && ID.test(item.id) ? item.id : '';
      if (id && !had.has(id)) { had.add(id); ids.push(id); }
    }
    page = typeof got.body.nextPageToken === 'string' ? got.body.nextPageToken : '';
    if (!page) return { ids, error: null };
  }
  return { ids, error: 'too_much_mail' };
}

// ---------------------------------------------------------------------------------------------------------------
// Deciding what one email is, and filing it.

const emailOf = "lower(trim(json_extract(CASE WHEN json_valid(data) THEN data ELSE '{}' END,'$.email')))";
/** Somebody the store already deals with: they have an order, or a request nobody threw out. */
async function knownCustomer(env: Env, email: string): Promise<boolean> {
  return Boolean(await env.DB.prepare(`SELECT 1 FROM orders WHERE ${emailOf}=? LIMIT 1`).bind(email).first()
    || await env.DB.prepare(`SELECT 1 FROM requests WHERE status NOT IN ('spam','deleted') AND ${emailOf}=? LIMIT 1`).bind(email).first());
}

/**
 * A reply a person sent straight from the mailbox. It is offered to the desk for every request that customer has
 * open, and the desk's own check decides whether it answers one: same recipient, same subject, sent after the
 * request. Nothing here marks a request answered by itself.
 */
async function offerReply(env: Env, message: Message, head: Head, text: string, received: number, run: ReaderRun): Promise<string> {
  const recipients = addressesIn([...(head.get('to') || []), ...(head.get('cc') || [])]).filter(email => !own(email)).slice(0, 10);
  const body = ownWords(text) || text.trim();
  let offered = 0;
  for (const recipient of recipients) {
    const rows = (await env.DB.prepare(`SELECT id FROM requests WHERE kind IN ('contact','affiliate','stock') AND status NOT IN ('spam','deleted') AND ${emailOf}=? AND created>? AND created<=? ORDER BY created DESC LIMIT 10`).bind(recipient, received - 60 * DAY, received + MINUTE).all<{ id: string }>()).results || [];
    for (const row of rows) {
      if (!UUID.test(row.id) || ++offered > 50) continue;
      try {
        const out = await recordMailboxReplies(env, [{ requestId: row.id, messageId: message.id, account: MAILBOX, recipient, sentAt: received, subject: first(head, 'subject'), body, providerThreadId: message.threadId, preview: false }], READER);
        run.answered += out.saved;
      } catch (error) {
        // The desk declined this one (for example, the other reader saved the same reply first). Anything else is retried.
        if (!(error as { status?: number })?.status) throw error;
      }
    }
  }
  return 'sent';
}

/** One email, start to finish. Returns what became of it; a thrown error means "try again next run". */
async function handle(env: Env, message: Message, received: number, started: number, run: ReaderRun): Promise<string> {
  // Mail from before the switch was turned on belongs to whoever read the mailbox until then.
  if (received < started) return 'before_start';
  const labels = new Set((Array.isArray(message.labelIds) ? message.labelIds : []).filter(label => typeof label === 'string'));
  if (labels.has('DRAFT') || labels.has('CHAT')) return 'draft';
  const head = headersOf(message.payload), sender = senderOf(first(head, 'from'));
  if (labels.has('SENT')) {
    // Only mail a person sent from the mailbox itself carries this label. The store's automatic emails never do,
    // so they can never close a request. An automatic answer sent from the mailbox does not count either.
    if (machineMail(head, message.payload, sender.email || MAILBOX) === 'automated') return 'automated';
    return offerReply(env, message, head, contentOf(message).text, received, run);
  }
  if (!sender.email) return 'no_sender';
  if (own(sender.email)) return 'own';
  const machine = machineMail(head, message.payload, sender.email);
  if (machine === 'automated') return 'automated';
  const marked = labels.has('SPAM');
  const known = machine === 'bulk' || marked ? await knownCustomer(env, sender.email) : false;
  if (machine === 'bulk' && !known) return 'bulk';
  const subject = first(head, 'subject'), content = contentOf(message);
  const out = await recordMailboxInquiries(env, [{
    account: MAILBOX, messageId: message.id, threadId: typeof message.threadId === 'string' ? message.threadId : '', from: sender.email, name: sender.name, subject,
    body: customerText(content.text, content.files, /^\s*(?:fwd?|wg|tr|rv)\s*:/i.test(subject)), receivedAt: received,
    // The mailbox provider's own spam folder is honoured for strangers only. A customer's email is never hidden there.
  }], { actor: READER, spam: marked && !known, prepared: true });
  run.saved += out.saved; run.joined += out.joined;
  return out.saved ? 'saved' : out.joined ? 'joined' : 'nothing';
}

// ---------------------------------------------------------------------------------------------------------------
// The run.

async function loadState(env: Env, from: number | null, now: number): Promise<State> {
  const saved = await env.DB.prepare('SELECT started,since,checked,attempted,alerted,error,summary FROM mailbox_reader_state WHERE id=1').first<State>();
  // A switch-on moment that has not come yet is not one the reader can start from. Without this, a wrong value
  // would move the start forward on every run and nothing would ever be filed.
  const asked = from != null && from <= now ? from : null;
  if (saved && !(asked != null && asked > saved.started)) return saved;
  const start = asked ?? now;
  // The first run, or the switch was turned on again later: a fresh bookmark, so older mail is never swept in.
  await env.DB.prepare("INSERT INTO mailbox_reader_state(id,started,since,checked,attempted,alerted,error,summary) VALUES(1,?,?,NULL,NULL,NULL,NULL,'{}') ON CONFLICT(id) DO UPDATE SET started=excluded.started,since=excluded.since,checked=NULL,attempted=NULL,alerted=NULL,error=NULL,summary='{}'").bind(start, start).run();
  return { started: start, since: start, checked: null, attempted: null, alerted: null, error: null, summary: '{}' };
}
/** A message that keeps failing is tried less often, so it cannot use up every run. */
const pause = (attempts: number) => attempts <= STUCK_AFTER ? 0 : Math.min(HOUR, (attempts - STUCK_AFTER) * 10 * MINUTE);
const REASONS: Record<string, string> = {
  no_key: 'The mailbox key is not set.', key_refused: 'The mailbox key is no longer accepted.', key_rejected: 'The mailbox key was rejected.',
  key_unreachable: 'The mailbox service did not answer.', mailbox_unreachable: 'The mailbox service did not answer.', mailbox_refused: 'The mailbox key no longer opens the mailbox.',
  too_much_mail: 'There is more mail than one check can read.', failed: 'The check itself failed.',
};

/**
 * The five-minute run. Lists what arrived since the bookmark, reads what it has not handled yet (oldest first, a
 * bounded number), files each email and remembers its identifier. The bookmark only moves once everything listed
 * is handled, so an email that could not be read is tried again and nothing is skipped. Never throws.
 */
export async function runMailboxReader(env: Env, deps: ReaderDeps = {}): Promise<ReaderRun> {
  const run: ReaderRun = { ran: false, error: null, listed: 0, read: 0, saved: 0, joined: 0, answered: 0, skipped: 0, waiting: 0, stuck: 0 };
  const send = deps.fetch || fetch;
  // `complete`: the mailbox was listed in full and every message the run asked for was answered by the mailbox.
  let state: State | null = null, now = 0, complete = false;
  try {
    const mode = await storeReadsMailbox(env);
    if (!mode.on) return run;
    run.ran = true;
    now = (deps.now || Date.now)();
    state = await loadState(env, mode.since, now);
    const key = await accessToken(env, send);
    if (!key.token) run.error = key.error;
    else {
      const from = Math.max(state.since - OVERLAP, state.started - START_MARGIN, now - CEILING);
      const list = await listMessages(key.token, send, Math.floor(from / 1000));
      run.error = list.error;
      run.listed = list.ids.length;
      // A mailbox that did not answer is tried again in five minutes. Too much mail still gets its newest part read.
      if (!list.error || list.error === 'too_much_mail') {
        const listed = !list.error;
        const seen = new Map<string, Seen>();
        for (let i = 0; i < list.ids.length; i += 80) {
          const chunk = list.ids.slice(i, i + 80);
          for (const row of (await env.DB.prepare(`SELECT message_id,outcome,attempts,updated FROM mailbox_reader_seen WHERE message_id IN (${chunk.map(() => '?').join(',')})`).bind(...chunk).all<Seen>()).results || []) seen.set(row.message_id, row);
        }
        // Not handled yet, fewest tries first and then oldest first: one bad email cannot hold up the ones behind it.
        const due = list.ids.map((id, index) => ({ id, index, row: seen.get(id) }))
          .filter(item => !item.row || (item.row.outcome === RETRY && item.row.updated + pause(item.row.attempts) <= now))
          .sort((a, b) => (a.row?.attempts || 0) - (b.row?.attempts || 0) || b.index - a.index).slice(0, PER_RUN);
        const mark = async (id: string, received: number, outcome: string) => {
          const attempts = (seen.get(id)?.attempts || 0) + 1;
          await env.DB.prepare('INSERT INTO mailbox_reader_seen(message_id,received,outcome,attempts,updated) VALUES(?,?,?,?,?) ON CONFLICT(message_id) DO UPDATE SET received=excluded.received,outcome=excluded.outcome,attempts=excluded.attempts,updated=excluded.updated').bind(id, received, outcome, attempts, now).run();
          seen.set(id, { message_id: id, outcome, attempts, updated: now });
        };
        const fetched: { id: string; received: number; message: Message }[] = [];
        let halted = false;
        for (let i = 0; i < due.length && !halted; i += TOGETHER) {
          const group = due.slice(i, i + TOGETHER);
          const answers = await Promise.all(group.map(item => read(GMAIL + '/' + item.id + '?format=full', key.token, send)));
          for (let n = 0; n < group.length; n++) {
            const got = answers[n], id = group[n].id;
            if (refused(got)) { halted = true; run.error = 'mailbox_refused'; continue; }
            if (limited(got)) { halted = true; run.error = run.error || 'mailbox_unreachable'; continue; }
            // Deleted for good between the list and the read: there is nothing left to bring in.
            if (got.status === 404) { await mark(id, now, 'gone'); run.skipped++; continue; }
            const received = got.status === 200 && got.body && typeof got.body === 'object' && got.body.id === id ? Number(got.body.internalDate) : NaN;
            if (!Number.isSafeInteger(received) || received <= 0) { await mark(id, now, RETRY); continue; }
            run.read++;
            fetched.push({ id, received, message: got.body as Message });
          }
        }
        // Oldest first, so the first email of a conversation is on the desk before the one that follows it.
        fetched.sort((a, b) => a.received - b.received);
        for (const item of fetched) {
          let outcome = RETRY;
          try { outcome = await handle(env, item.message, item.received, state.started, run); } catch { outcome = RETRY; }
          await mark(item.id, item.received, outcome);
          if (!['saved', 'joined', 'sent', RETRY].includes(outcome)) run.skipped++;
        }
        for (const id of list.ids) {
          const row = seen.get(id);
          if (!row || row.outcome === RETRY) { run.waiting++; if (row && row.attempts >= STUCK_AFTER) run.stuck++; }
        }
        // The bookmark moves only when the whole list was seen and nothing in it is still waiting.
        if (listed && !run.waiting) state.since = Math.max(state.since, now);
        if (listed) await env.DB.prepare('DELETE FROM mailbox_reader_seen WHERE received<?').bind(state.since - OVERLAP - 2 * DAY).run();
        // Reached only when nothing above failed. A mailbox that stopped answering part-way does not count as read.
        complete = listed && !halted;
      }
    }
  } catch { run.error = run.error || 'failed'; }
  if (!state) return run;
  // What the run leaves behind: when the mailbox was last read in full, what went wrong, and counts. One alert per outage.
  try {
    if (complete) state.checked = now;
    let alerted = state.alerted;
    if (!run.error) alerted = null;
    else if (alerted == null && now - (state.checked ?? state.started) >= ALERT_AFTER) {
      const text = 'BIOMOD store: new customer email has not been read since ' + new Date(state.checked ?? state.started).toISOString().slice(0, 16).replace('T', ' ') + ' UTC.\n'
        + (REASONS[run.error] || REASONS.failed) + '\nReplies from the desk still send. Customer emails wait in the mailbox until this is fixed.';
      const tell = deps.alert || ((message: string) => sendTelegramText(env, message));
      const sent = await Promise.resolve().then(() => tell(text)).catch(() => 0);
      if (sent) alerted = now;
    }
    const counts = { listed: run.listed, read: run.read, saved: run.saved, joined: run.joined, answered: run.answered, skipped: run.skipped, waiting: run.waiting, stuck: run.stuck };
    await env.DB.prepare('UPDATE mailbox_reader_state SET since=?,checked=?,attempted=?,alerted=?,error=?,summary=? WHERE id=1 AND started=?').bind(state.since, state.checked, now, alerted, run.error, JSON.stringify(counts), state.started).run();
  } catch { run.error = run.error || 'failed'; }
  return run;
}

// ---------------------------------------------------------------------------------------------------------------
// An email a computer hands over.

/** Emails the store reads for itself in one hand-over. Any more are filed as the computer gave them. */
export const HANDED_OVER_MAX = 8;
/**
 * What the rules in handle() leave off the desk: mail no person wrote, list and marketing mail from a stranger, a
 * draft, mail with no sender, the store's own mail, and a reply somebody sent from the mailbox. An outcome that is
 * not named here is handed back to be filed as given.
 */
const LEFT_OUT: ReadonlySet<string> = new Set(['automated', 'bulk', 'draft', 'no_sender', 'own', 'sent']);

/**
 * Owner (Dec 11 2026): the store files every customer email itself. A computer's mailbox bridge may still notice
 * an email before the five-minute run does; its hand-over arrives through lib/request-replies.ts. While the store
 * reads its own mailbox it then reads that email itself, straight from the mailbox, and files it exactly as its
 * own run would: the same text, the same note of the files that came with it, the same rules for spam and list
 * mail, the same name in the change history. Whether a computer is on or off makes no difference to what the desk
 * shows.
 *
 * Dec 13 2026: that holds for an email the rules leave off the desk too (LEFT_OUT). The first version handed such
 * an email back, and the door filed it as the computer gave it: two days in, a computer handed over a stranger's
 * marketing email twelve hours after the five-minute run had left it out, and it reached the desk as a new
 * request with a staff alert. The store's ruling now stands whichever way the email arrives, whether the run made
 * it earlier or this hand-over makes it now.
 *
 * Returns the hand-overs the store has not ruled on itself, for the caller to file as given, exactly as before:
 * everything while the switch is off or the mailbox key does not work, mail from before the switch-on, mail this
 * reader has already put on the desk or had nothing to add from (the desk's own check keeps it from being filed
 * twice), an email the mailbox would not give just now, and everything past the cap. It only reads the mailbox,
 * and the reader's own bookmark and alarm are left to the five-minute run. Never throws.
 */
export async function fileHandedOver(env: Env, messages: unknown[], deps: ReaderDeps = {}): Promise<{ left: unknown[]; saved: number; joined: number }> {
  const run: ReaderRun = { ran: true, error: null, listed: 0, read: 0, saved: 0, joined: 0, answered: 0, skipped: 0, waiting: 0, stuck: 0 };
  // The hand-overs the store has dealt with itself: put on the desk, or ruled off it. Kept outside the work below,
  // so that a failure part-way never hands back an email that is already dealt with as if nothing had happened.
  const taken = new Set<unknown>();
  const result = () => ({ left: taken.size ? messages.filter(raw => !taken.has(raw)) : messages, saved: run.saved, joined: run.joined });
  try {
    if (!messages.length) return result();
    const mode = await storeReadsMailbox(env);
    if (!mode.on) return result();
    const now = (deps.now || Date.now)(), send = deps.fetch || fetch;
    const state = await env.DB.prepare('SELECT started FROM mailbox_reader_state WHERE id=1').first<{ started: number }>();
    // No run yet since the switch was turned on, or turned on again: the reader has not taken the mailbox over.
    if (!state || (mode.since != null && mode.since <= now && mode.since > state.started)) return result();
    const started = state.started;
    // What the desk's door would accept, with an identifier the mailbox can be asked for, received since the start.
    const mine = (raw: any): raw is { messageId: string } => Boolean(raw) && typeof raw === 'object' && coaEmail(raw.account) === MAILBOX
      && typeof raw.messageId === 'string' && ID.test(raw.messageId) && Number.isSafeInteger(raw.receivedAt) && raw.receivedAt >= started && typeof raw.body === 'string';
    const wanted = [...new Set(messages.filter(mine).map(raw => raw.messageId))];
    if (!wanted.length) return result();
    const seen = new Map<string, Seen>();
    for (const row of (await env.DB.prepare(`SELECT message_id,outcome,attempts,updated FROM mailbox_reader_seen WHERE message_id IN (${wanted.map(() => '?').join(',')})`).bind(...wanted).all<Seen>()).results || []) seen.set(row.message_id, row);
    // The reader has already ruled these off the desk. The mailbox is not asked again, and they are not handed back.
    for (const raw of messages) if (mine(raw) && LEFT_OUT.has(seen.get(raw.messageId)?.outcome ?? '')) taken.add(raw);
    const fresh = wanted.filter(id => { const row = seen.get(id); return !row || row.outcome === RETRY; }).slice(0, HANDED_OVER_MAX);
    if (!fresh.length) return result();
    const key = await accessToken(env, send);
    if (!key.token) return result();
    const fetched: { id: string; received: number; message: Message }[] = [];
    let halted = false;
    for (let i = 0; i < fresh.length && !halted; i += TOGETHER) {
      const group = fresh.slice(i, i + TOGETHER);
      const answers = await Promise.all(group.map(id => read(GMAIL + '/' + id + '?format=full', key.token, send)));
      for (let n = 0; n < group.length; n++) {
        const got = answers[n], id = group[n];
        // The key or the mailbox is in trouble: the five-minute run reports that. Nothing more is asked here, so
        // the computer is not kept waiting on a mailbox that does not answer.
        if (!got.status || refused(got) || limited(got)) { halted = true; continue; }
        const received = got.status === 200 && got.body && typeof got.body === 'object' && got.body.id === id ? Number(got.body.internalDate) : NaN;
        if (Number.isSafeInteger(received) && received > 0) fetched.push({ id, received, message: got.body as Message });
      }
    }
    // Oldest first, so the first email of a conversation is on the desk before the one that follows it.
    fetched.sort((a, b) => a.received - b.received);
    for (const item of fetched) {
      let outcome: string;
      // A failure here is not counted against the email: the five-minute run meets it next and keeps its own count.
      try { outcome = await handle(env, item.message, item.received, started, run); } catch { continue; }
      // An email the store has just put on the desk, or has just ruled off it, is taken off the computer's hands.
      // Anything else it made of the email ('nothing' to add, mail from before the switch-on) goes back through
      // the door as given.
      if (outcome === 'saved' || outcome === 'joined' || LEFT_OUT.has(outcome)) for (const raw of messages) if (mine(raw) && raw.messageId === item.id) taken.add(raw);
      // The reader's own note of what became of the email, so its next run does not read it a second time. An
      // email whose note could not be written is simply read once more by that run, which then finds it filed.
      await env.DB.prepare('INSERT INTO mailbox_reader_seen(message_id,received,outcome,attempts,updated) VALUES(?,?,?,?,?) ON CONFLICT(message_id) DO UPDATE SET received=excluded.received,outcome=excluded.outcome,attempts=excluded.attempts,updated=excluded.updated')
        .bind(item.id, item.received, outcome, (seen.get(item.id)?.attempts || 0) + 1, now).run().catch(() => undefined);
    }
  } catch { /* Whatever was not filed above is still handed back, or is met by the five-minute run. */ }
  return result();
}
