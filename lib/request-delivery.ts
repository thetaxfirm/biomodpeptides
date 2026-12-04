// Owner request (Dec 4 2026): the person answering customers works from their own store account, and no computer
// has to be on for a reply to go out. While settings.reply_delivery_v1.mode is 'store', a staff reply is prepared
// and sent from here through the store's mail provider.
//
// Nothing here decides whether a reply may go. Every step runs through the same reply-desk safeguards a computer's
// bridge runs through (prepare, validate, acknowledge), so the recipient, the wording, the report and the approval
// are checked exactly as before. This file never writes a reply and never sends one a person did not press Send on.
import { coaHash } from './coa-delivery';
import { customerCare, type CustomerCare } from './customer-mail';
import { REPLY_SENDER, STORE_READY, STORE_SENDER, claimStaffReply, handleReplyBridge, refuseStorePreparation, releaseStoreSend, stopStoreSend, storeSendJob, storeSendsReplies, storedReply, type StoredReply } from './request-replies';

type Env = { DB: D1Database; RESEND_API_KEY?: string };
export type DeliveryDeps = { fetch?: typeof fetch; now?: () => number; uuid?: () => string };
export type Delivery = { state: 'draft' | 'sent' | 'sending' | 'stopped' | 'idle'; message: string };

// The provider remembers a send for 24 hours. Inside that time a repeat with the same key cannot send twice; after
// it, a repeat could. So an unconfirmed send is never repeated once it is 23 hours old.
const REPEAT_WINDOW = 23 * 3600000;
// A send that is still on its way belongs to the worker that started it. The five-minute run leaves it alone this long.
const IN_FLIGHT = 120000;
export const STORE_SEND_REFUSED = 'store_send_refused', STORE_SEND_UNKNOWN = 'store_send_unknown', STORE_MAIL_UNAVAILABLE = 'store_mail_unavailable';
const CHANGED = 'This reply changed before it could be sent. Open it and check it.';

const escape = (value: string) => value.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const paragraphs = (value: string) => value.split(/\n\s*\n/).map(part => `<p>${escape(part).replace(/\n/g, '<br>')}</p>`).join('');
/** The reply, then what the customer wrote: the same shape a computer's bridge sends. */
export function replyHtml(reply: string, request: { name: string; message: string; origin: string }) {
  const body = paragraphs(reply);
  return request.origin === 'order' || !request.message.trim() ? body : body + '<blockquote>' + paragraphs(`${request.name || 'You'} wrote:\n${request.message}`) + '</blockquote>';
}
/** The closing block under every desk reply. Text only; the name is the one saved for the person who answers customers. */
export function deskSignature(care: CustomerCare) {
  return '<div style="margin-top:14px"><div style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.5;color:#2b2118">'
    + '<div style="font-weight:700">' + escape(care.name) + '</div><div>' + escape(care.team) + '</div>'
    + '<div><a href="mailto:' + REPLY_SENDER + '" style="color:#2b2118">' + REPLY_SENDER + '</a></div>'
    + '<div><a href="https://trybiomod.com" style="color:#9C4824">trybiomod.com</a></div>'
    + '<div style="font-size:10px;color:#6d6154;margin-top:8px">For research use only. Not intended for human or veterinary use, diagnosis, treatment, or consumption.</div>'
    + '<div style="font-size:10px;color:#6f6355;line-height:1.45;max-width:560px;margin-top:6px">CONFIDENTIALITY NOTICE: This email and any attachments are intended solely for the named recipient(s) and may contain privileged, confidential, or legally protected information. If you are not the intended recipient, any use, dissemination, distribution, copying, or storage of this message is strictly prohibited. If you received this in error, please notify the sender by reply and permanently delete this message and all attachments without reading, printing, or saving them.</div>'
    + '</div></div>';
}

const refusal = (error: unknown) => (error as { status?: number })?.status ? String((error as Error).message) : null;
const storeOwned = (row: StoredReply) => Boolean(row.ready_id?.startsWith(STORE_READY));
const sentTo = (row: StoredReply): Delivery => ({ state: 'sent', message: 'Sent to ' + row.recipient + '.' });
const onItsWay: Delivery = { state: 'sending', message: 'Sending now. Nothing else to press.' };

/**
 * Take one staff reply as far as it may go: a saved draft becomes ready, an approved reply is sent.
 * `resume` is for the five-minute run only: it finishes a send whose outcome never came back.
 * Safe to call twice or from two places at once: every step is a compare-and-set, and the provider call carries one
 * key per reply revision, so a repeat cannot produce a second email.
 */
export async function deliverStaffReply(env: Env, jobId: string, deps: DeliveryDeps = {}, options: { resume?: boolean } = {}): Promise<Delivery> {
  const now = deps.now || Date.now;
  let row = await storedReply(env, jobId);
  if (!row || row.mode !== 'staff') return { state: 'idle', message: '' };
  if (row.status === 'queued' || (row.status === 'preparing' && (row.lease_until || 0) <= now())) {
    const { job } = await claimStaffReply(env, jobId);
    if (job) {
      try {
        await handleReplyBridge(env, { action: 'complete', id: job.id, revision: job.revision, leaseToken: job.leaseToken, readyId: STORE_READY + (deps.uuid || (() => crypto.randomUUID()))(), body: job.proposedBody, model: 'staff' }, STORE_SENDER);
      } catch (error) {
        const why = refusal(error);
        if (!why) throw error;
        await refuseStorePreparation(env, { id: job.id, revision: job.revision, leaseToken: job.leaseToken, reason: why });
      }
    }
    row = await storedReply(env, jobId);
    if (!row) return { state: 'idle', message: '' };
  }
  if (row.status === 'sent') return sentTo(row);
  if (row.status === 'sending') return options.resume && storeOwned(row) && !row.provider_message_id && (row.send_locked_at || 0) <= now() - IN_FLIGHT ? send(env, row, deps, true) : onItsWay;
  if (row.status === 'ready' && storeOwned(row) && !row.send_locked_at) return row.approved_at ? send(env, row, deps, false) : { state: 'draft', message: 'Draft saved. Nothing was sent.' };
  if (row.status === 'needs_review' || row.status === 'cancelled') return { state: 'stopped', message: 'Not sent. Open the reply to see why.' };
  // Queued or being prepared by another worker, or prepared by a computer before the store took over.
  return { state: 'idle', message: row.approved_at ? 'Queued to send.' : 'Saving the draft.' };
}

async function send(env: Env, row: StoredReply, deps: DeliveryDeps, resume: boolean): Promise<Delivery> {
  const now = deps.now || Date.now, step = { id: row.id, revision: row.revision, readyId: row.ready_id! };
  const release = async (reason: string, message: string): Promise<Delivery> => { await releaseStoreSend(env, { ...step, reason }); return { state: 'stopped', message }; };
  const unknown = () => release(STORE_SEND_UNKNOWN, 'The store could not confirm this email went out. Check before sending it again.');
  if (resume && (row.send_locked_at || 0) <= now() - REPEAT_WINDOW) return unknown();
  const key = env.RESEND_API_KEY?.trim();
  if (!key) {
    if (resume) return onItsWay;
    await stopStoreSend(env, { ...step, reason: STORE_MAIL_UNAVAILABLE });
    return { state: 'stopped', message: 'The store mail service is not available, so nothing was sent. Tell the owner.' };
  }
  // The whole message is built before the reply is locked, so a lock is only ever taken for a message that can go.
  const [job, care] = await Promise.all([storeSendJob(env, row), customerCare(env)]);
  const body = job ? replyHtml(row.body, job.request) : '';
  if (resume) {
    // A repeat must be the very message that was locked. If it can no longer be rebuilt, its outcome stays unknown.
    if (!job || await coaHash(body) !== row.send_body_hash) return unknown();
  } else {
    if (!job) { const why = 'The request or its report can no longer be verified. Check the reply and press Send again.'; await stopStoreSend(env, { ...step, reason: why }); return { state: 'stopped', message: why }; }
    try {
      await handleReplyBridge(env, { action: 'validate', ...step, recipient: row.recipient, sender: REPLY_SENDER, attachmentSha256: job.coa.state === 'matched' ? job.coa.sha256 ?? null : null, extraSha256s: job.coa.state === 'matched' ? (job.coa.extras || []).map(extra => extra.sha256) : [], body }, STORE_SENDER);
    } catch (error) {
      const why = refusal(error);
      if (!why) throw error;
      const latest = await storedReply(env, row.id);
      if (latest?.status === 'sent') return sentTo(latest);
      if (latest?.status === 'sending') return onItsWay;
      if (!(await stopStoreSend(env, { ...step, reason: why }))) return { state: 'stopped', message: CHANGED };
      return { state: 'stopped', message: why };
    }
  }
  let response: Response | null = null, out: any = null;
  try {
    response = await (deps.fetch || fetch)('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'User-Agent': 'trybiomod-store', 'Idempotency-Key': 'desk-reply-' + row.id + '-r' + row.revision },
      body: JSON.stringify({
        from: care.displayName + ' <' + REPLY_SENDER + '>', to: [row.recipient], ...(job!.bcc && job!.bcc !== row.recipient ? { bcc: [job!.bcc] } : {}), reply_to: REPLY_SENDER, subject: row.subject,
        html: body + deskSignature(care), ...(job!.attachments.length ? { attachments: job!.attachments.map(file => ({ filename: file.filename, content: file.base64 })) } : {}),
      }),
      redirect: 'manual', signal: AbortSignal.timeout(20000),
    });
    out = await response.json().catch(() => null);
  } catch { response = null; }
  if (response?.ok && typeof out?.id === 'string' && /^[a-f0-9-]{36}$/i.test(out.id)) {
    try { await handleReplyBridge(env, { action: 'sent', ...step, providerMessageId: out.id, body, sentAt: now() }, STORE_SENDER); }
    catch (error) {
      // A second worker may have recorded the same receipt a moment earlier.
      const latest = await storedReply(env, row.id);
      if (latest?.status !== 'sent' || latest.provider_message_id !== out.id) throw error;
    }
    return sentTo(row);
  }
  // No answer, an unreadable answer or a busy provider: the reply stays locked and the five-minute run repeats the
  // same call with the same key.
  const status = response?.status || 0;
  if (!response || response.ok || status === 408 || status === 429 || status >= 500) return onItsWay;
  if (status === 409) return out?.name === 'invalid_idempotent_request' ? unknown() : onItsWay;
  // A plain refusal on the first try means nothing went out. On a repeat the first try is still unaccounted for.
  return resume ? unknown() : release(STORE_SEND_REFUSED, 'The mail service refused this email, so it was not sent. Check the address and send it again.');
}

/** Prepare (and, when approved, send) the staff reply saved for one request. Used right after a staff member saves or sends. */
export async function settleStaffReply(env: Env, requestId: string, deps: DeliveryDeps = {}): Promise<Delivery | null> {
  if (!(await storeSendsReplies(env))) return null;
  const row = await env.DB.prepare("SELECT id FROM request_reply_drafts WHERE request_id=? AND mode='staff'").bind(requestId).first<{ id: string }>();
  return row ? deliverStaffReply(env, row.id, deps) : null;
}

/**
 * The five-minute safety net. Finishes anything a staff member's own click did not: a reply still waiting, or a send
 * whose answer never came back. It only ever touches staff replies the store itself prepared. Never throws.
 */
export async function runStaffReplyDelivery(env: Env, deps: DeliveryDeps = {}) {
  const result = { handled: 0, failed: 0 };
  try {
    if (!(await storeSendsReplies(env))) return result;
    const now = (deps.now || Date.now)();
    const rows = (await env.DB.prepare("SELECT id FROM request_reply_drafts WHERE mode='staff' AND ((status='queued' AND updated<=?) OR (status='preparing' AND lease_until<=?) OR (status='ready' AND approved_at IS NOT NULL AND send_locked_at IS NULL AND ready_id LIKE 'store-%' AND updated<=?) OR (status='sending' AND ready_id LIKE 'store-%' AND provider_message_id IS NULL AND send_locked_at<=?)) ORDER BY approved_at IS NULL,updated,id LIMIT 5").bind(now - 60000, now, now - 60000, now - IN_FLIGHT).all<{ id: string }>()).results;
    for (const row of rows) {
      try { await deliverStaffReply(env, row.id, deps, { resume: true }); result.handled++; }
      catch { result.failed++; }
    }
  } catch { result.failed++; }
  return result;
}
