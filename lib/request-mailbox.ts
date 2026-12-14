// Owner rule (Dec 1 2026): every customer question reaches the reply desk. Email sent straight to the store
// mailbox, or in reply to an automatic store email, is entered here as a desk request. Two readers bring it in: a
// computer's mailbox bridge, and since Dec 4 2026 the store itself (lib/mailbox-reader.ts). Both use this one door,
// so an email either of them has already filed is never filed twice. Since Dec 11 2026, while the store reads its
// own mailbox, an email a computer hands over is read and filed by the store itself (fileHandedOver in that file);
// the computer's own version comes through here only when the store has not ruled on the email itself. Since Dec 13
// 2026 an email the store's rules leave off the desk (list mail from a stranger, an automatic answer) is not filed
// from a hand-over either.
// Saves requests and queues the staff alert. Never emails the customer.
import { coaEmail, coaHash } from './coa-delivery';
import { withAuditDb } from './change-history';
import { enqueueRequestAlert, processCoaOutbox, type CoaEnvironment } from './coa-outbox';
import { looksLikePitchText } from './request-issues';
import { looksLikeSolicitation } from './reply-gate';
import { followupStateStatements } from './request-followups';

type Env = { DB: D1Database; STORE_ADMIN_EMAILS?: string };
const fail = (message: string, status = 400): never => { throw Object.assign(new Error(message), { status }); };
export const MAILBOX = 'contact@trybiomod.com';
/** The store's own sending addresses: mail from them is never a customer question. */
export const OWN_ADDRESSES: ReadonlySet<string> = new Set([MAILBOX, 'research@biomodpeptides.com']);
const OWN = OWN_ADDRESSES;
export const MESSAGE_MAX = 5000;
const WINDOW = 14 * 86400000;
const clean = (value: unknown, max: number) => typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';
const line = (value: unknown, max: number) => clean(value, max).replace(/\s+/g, ' ');
const owners = (env: Env) => (env.STORE_ADMIN_EMAILS || '').split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
const uuidFrom = (hash: string) => `${hash.slice(0, 8)}-${hash.slice(8, 12)}-${hash.slice(12, 16)}-${hash.slice(16, 20)}-${hash.slice(20, 32)}`;
/** The customer's own words: the quoted earlier email under a reply is left out. */
export const ownWords = (body: string) => ('\n' + body).split(/\n(?:\s*>|\s*On [^\n]{1,300}\bwrote:|\s*From:\s|-{2,}\s*Original Message)/i)[0].replace(/\n{3,}/g, '\n\n').trim();
/** A subject line without its reply and forward marks, for comparing an answer with the email it answers. */
export function subjectKey(value: string) {
  let subject = value.replace(/\s+/g, ' ').trim().toLowerCase();
  for (let pass = 0; pass < 10; pass++) {
    const next = subject.replace(/^(?:re|fwd?|aw|sv|antw|tr|rv)\s*(?:\[\d+\])?\s*:\s*/, '');
    if (next === subject) break;
    subject = next;
  }
  return subject.slice(0, 120);
}
const ANSWER_WINDOW = 30 * 86400000;
type Mail = { account: string; messageId: string; threadId: string; email: string; message: string; receivedAt: number };
/** Adds one customer email to a conversation the desk already holds, and an answered request reopens.
 * One email, one row: both import paths look the email up by its provider identifier before storing it. */
async function addToConversation(env: Env, db: D1Database, requestId: string, mail: Mail, now: number) {
  const rowId = await coaHash('mailbox-followup:' + mail.account + ':' + mail.messageId);
  if (await env.DB.prepare("SELECT 1 FROM request_reply_messages WHERE id=? OR (request_id=? AND direction='incoming' AND provider_message_id=?) LIMIT 1").bind(rowId, requestId, mail.messageId).first()) return false;
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO request_reply_messages(id,request_id,direction,body,created,provider_message_id,provider_thread_id,sender,recipient,attachment_hash) VALUES(?,?,'incoming',?,?,?,?,?,?,NULL)").bind(rowId, requestId, mail.message, mail.receivedAt, mail.messageId, mail.threadId || null, mail.email, MAILBOX),
    ...followupStateStatements(db, requestId, [rowId], now),
  ]);
  return true;
}

/** Set only by the store's own reader, never from a bridge request.
 * actor: who the change history names. spam: the mailbox provider filed it as spam and the sender is not a known
 * customer, so a new request is filed under Spam and alerts nobody. prepared: the text is already the sender's own
 * words, so it is stored as given. */
export type MailboxImportOptions = { actor?: string; spam?: boolean; prepared?: boolean };
export async function recordMailboxInquiries(env: Env, messages: unknown, options: MailboxImportOptions = {}) {
  if (!Array.isArray(messages) || messages.length > 20) fail('Send at most 20 messages.');
  const now = Date.now(), db = withAuditDb(env.DB, { source: 'system', actor: options.actor || 'Jarvis mailbox import', actorType: 'system' });
  let saved = 0, joined = 0;
  for (const raw of messages as any[]) {
    const account = coaEmail(raw?.account), email = coaEmail(raw?.from), messageId = typeof raw?.messageId === 'string' ? raw.messageId : '';
    const threadId = typeof raw?.threadId === 'string' && raw.threadId.length <= 300 ? raw.threadId : '';
    if (!raw || typeof raw !== 'object' || account !== MAILBOX || !messageId || messageId.length > 300 || !Number.isSafeInteger(raw.receivedAt) || typeof raw.body !== 'string') fail('Invalid message.');
    // Our own mail, undeliverable senders and anything outside the recent window are not customer questions.
    if (!email || OWN.has(email) || raw.receivedAt < now - WINDOW || raw.receivedAt > now + 300000) continue;
    const message = (options.prepared ? clean(raw.body, 20000) : ownWords(clean(raw.body, 20000))).slice(0, MESSAGE_MAX);
    if (!message) continue;
    const subject = line(raw.subject, 150) || 'Email to ' + MAILBOX, name = line(raw.name, 100) || email;
    const id = uuidFrom(await coaHash('mailbox-inquiry:' + account + ':' + messageId));
    if (await env.DB.prepare('SELECT 1 FROM requests WHERE id=?').bind(id).first()) continue;
    if (threadId) {
      // One email, one place. An email already added to a request stays there for good, whatever happened to that
      // request since. Without this, a second reader meeting the same email after the request was answered would
      // show the customer's old words again as a new question.
      if (await env.DB.prepare("SELECT 1 FROM requests WHERE kind='contact' AND json_extract(CASE WHEN json_valid(data) THEN data ELSE '{}' END,'$.mailbox.threadId')=? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(data) THEN data ELSE '{}' END,'$.mailbox.messageIds') WHERE value=?) LIMIT 1").bind(threadId, messageId).first()) continue;
      // A conversation the desk already holds takes the email itself, exactly as the follow-up import does: it is
      // added to that conversation and an answered request reopens. Owner rule (Dec 4 2026): no customer email may
      // wait on one particular computer. Before this, only the Mac that had sent the answer could import a reply.
      const holders = (await env.DB.prepare("SELECT r.id,lower(trim(COALESCE(json_extract(CASE WHEN json_valid(r.data) THEN r.data ELSE '{}' END,'$.email'),''))) email FROM requests r WHERE r.id IN (SELECT request_id FROM request_reply_drafts WHERE provider_thread_id=? UNION SELECT request_id FROM request_reply_messages WHERE provider_thread_id=?) ORDER BY r.created DESC LIMIT 20").bind(threadId, threadId).all<{ id: string; email: string }>()).results || [];
      if (holders.length) {
        const held = holders.find(holder => holder.email === email);
        if (held) {
          if (await addToConversation(env, db, held.id, { account: MAILBOX, messageId, threadId, email, message, receivedAt: raw.receivedAt }, now)) joined++;
          continue;
        }
        // Staff and owners writing inside a desk conversation are not customers.
        if (owners(env).includes(email) || await env.DB.prepare('SELECT 1 FROM staff WHERE email=?').bind(email).first()) continue;
        // Anyone else in that conversation falls through and gets a request of their own, so nothing is lost.
      }
      // A second email in the same conversation joins the request that is still waiting for an answer.
      const open = await env.DB.prepare("SELECT id,data FROM requests WHERE kind='contact' AND status IN ('new','in_progress') AND json_extract(data,'$.mailbox.threadId')=? AND lower(trim(json_extract(data,'$.email')))=? ORDER BY created DESC LIMIT 1").bind(threadId, email).first<{ id: string; data: string }>();
      if (open) {
        let data: any; try { data = JSON.parse(open.data); } catch { data = null; }
        const ids: string[] = Array.isArray(data?.mailbox?.messageIds) ? data.mailbox.messageIds : [];
        if (!data || ids.includes(messageId)) continue;
        data.message = (String(data.message || '') + '\n\nLater email, ' + new Date(raw.receivedAt).toISOString().slice(0, 16).replace('T', ' ') + ' UTC:\n' + message).slice(0, MESSAGE_MAX);
        data.mailbox = { ...data.mailbox, messageIds: [...ids, messageId].slice(-50) };
        const result = await db.prepare("UPDATE requests SET data=? WHERE id=? AND data=? AND status IN ('new','in_progress')").bind(JSON.stringify(data), open.id, open.data).run();
        joined += result.meta.changes || 0;
        continue;
      }
    }
    // An answer to a reply the store sent itself. That reply never passed through a mailbox, so the customer's
    // answer arrives as a conversation no computer has seen. It belongs to the customer's most recent conversation
    // the store answered under the same subject. No match: it becomes a request of its own below, so nothing is lost.
    const key = subjectKey(line(raw.subject, 400));
    if (key) {
      const answered = (await env.DB.prepare("SELECT m.request_id id,d.subject subject FROM request_reply_messages m JOIN request_reply_drafts d ON d.request_id=m.request_id JOIN requests r ON r.id=m.request_id WHERE m.direction='outgoing' AND m.recipient=? AND m.ready_id LIKE 'store-%' AND m.created>=? AND m.created<=? AND r.status NOT IN ('spam','deleted') ORDER BY m.created DESC LIMIT 20").bind(email, raw.receivedAt - ANSWER_WINDOW, raw.receivedAt).all<{ id: string; subject: string }>()).results || [];
      const match = answered.find(row => subjectKey(row.subject) === key);
      if (match) {
        if (await addToConversation(env, db, match.id, { account: MAILBOX, messageId, threadId, email, message, receivedAt: raw.receivedAt }, now)) joined++;
        continue;
      }
    }
    const spam = Boolean(options.spam) || looksLikePitchText(subject, message) || looksLikeSolicitation(subject, message);
    const data = { name, email, subject, message, origin: 'mailbox', receivedAt: raw.receivedAt, mailbox: { account, ...(threadId ? { threadId } : {}), messageIds: [messageId] } };
    const result = await db.prepare('INSERT OR IGNORE INTO requests(id,owner,kind,data,status,created) VALUES(?,?,?,?,?,?)').bind(id, null, 'contact', JSON.stringify(data), spam ? 'spam' : 'new', now).run();
    if (!result.meta.changes) continue;
    saved++;
    // The saved request stands even if the staff alert cannot be queued or sent. Supplier pitches alert nobody.
    if (!spam) await enqueueRequestAlert(env as CoaEnvironment, id).then(() => processCoaOutbox(env as CoaEnvironment, { requestId: id, purpose: 'request-alert', limit: 1 })).catch(() => undefined);
  }
  return { ok: true, saved, joined };
}
