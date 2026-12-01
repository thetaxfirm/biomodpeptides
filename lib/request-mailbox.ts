// Owner rule (Dec 1 2026): every customer question reaches the reply desk. Email sent straight to the store
// mailbox, or in reply to an automatic store email, is entered here as a desk request by the mailbox bridge.
// Saves requests and queues the staff alert. Never emails the customer.
import { coaEmail, coaHash } from './coa-delivery';
import { withAuditDb } from './change-history';
import { enqueueRequestAlert, processCoaOutbox, type CoaEnvironment } from './coa-outbox';
import { looksLikePitchText } from './request-issues';
import { looksLikeSolicitation } from './reply-gate';

type Env = { DB: D1Database };
const fail = (message: string, status = 400): never => { throw Object.assign(new Error(message), { status }); };
const MAILBOX = 'contact@trybiomod.com';
const OWN = new Set([MAILBOX, 'research@biomodpeptides.com']);
const MESSAGE_MAX = 5000, WINDOW = 14 * 86400000;
const clean = (value: unknown, max: number) => typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';
const line = (value: unknown, max: number) => clean(value, max).replace(/\s+/g, ' ');
const uuidFrom = (hash: string) => `${hash.slice(0, 8)}-${hash.slice(8, 12)}-${hash.slice(12, 16)}-${hash.slice(16, 20)}-${hash.slice(20, 32)}`;
/** The customer's own words: the quoted earlier email under a reply is left out. */
const ownWords = (body: string) => ('\n' + body).split(/\n(?:\s*>|\s*On [^\n]{1,300}\bwrote:|\s*From:\s|-{2,}\s*Original Message)/i)[0].replace(/\n{3,}/g, '\n\n').trim();

export async function recordMailboxInquiries(env: Env, messages: unknown) {
  if (!Array.isArray(messages) || messages.length > 20) fail('Send at most 20 messages.');
  const now = Date.now(), db = withAuditDb(env.DB, { source: 'system', actor: 'Jarvis mailbox import', actorType: 'system' });
  let saved = 0, joined = 0;
  for (const raw of messages as any[]) {
    const account = coaEmail(raw?.account), email = coaEmail(raw?.from), messageId = typeof raw?.messageId === 'string' ? raw.messageId : '';
    const threadId = typeof raw?.threadId === 'string' && raw.threadId.length <= 300 ? raw.threadId : '';
    if (!raw || typeof raw !== 'object' || account !== MAILBOX || !messageId || messageId.length > 300 || !Number.isSafeInteger(raw.receivedAt) || typeof raw.body !== 'string') fail('Invalid message.');
    // Our own mail, undeliverable senders and anything outside the recent window are not customer questions.
    if (!email || OWN.has(email) || raw.receivedAt < now - WINDOW || raw.receivedAt > now + 300000) continue;
    const message = ownWords(clean(raw.body, 20000)).slice(0, MESSAGE_MAX);
    if (!message) continue;
    const subject = line(raw.subject, 150) || 'Email to ' + MAILBOX, name = line(raw.name, 100) || email;
    const id = uuidFrom(await coaHash('mailbox-inquiry:' + account + ':' + messageId));
    if (await env.DB.prepare('SELECT 1 FROM requests WHERE id=?').bind(id).first()) continue;
    if (threadId) {
      // A conversation the desk already holds is updated by the follow-up import, never opened twice.
      if (await env.DB.prepare('SELECT 1 FROM request_reply_drafts WHERE provider_thread_id=? UNION ALL SELECT 1 FROM request_reply_messages WHERE provider_thread_id=? LIMIT 1').bind(threadId, threadId).first()) continue;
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
    const spam = looksLikePitchText(subject, message) || looksLikeSolicitation(subject, message);
    const data = { name, email, subject, message, origin: 'mailbox', receivedAt: raw.receivedAt, mailbox: { account, ...(threadId ? { threadId } : {}), messageIds: [messageId] } };
    const result = await db.prepare('INSERT OR IGNORE INTO requests(id,owner,kind,data,status,created) VALUES(?,?,?,?,?,?)').bind(id, null, 'contact', JSON.stringify(data), spam ? 'spam' : 'new', now).run();
    if (!result.meta.changes) continue;
    saved++;
    // The saved request stands even if the staff alert cannot be queued or sent. Supplier pitches alert nobody.
    if (!spam) await enqueueRequestAlert(env as CoaEnvironment, id).then(() => processCoaOutbox(env as CoaEnvironment, { requestId: id, purpose: 'request-alert', limit: 1 })).catch(() => undefined);
  }
  return { ok: true, saved, joined };
}
