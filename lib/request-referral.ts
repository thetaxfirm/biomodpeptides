// Refer a customer to the owner (owner request, Dec 3 2026).
// One click in the reply desk emails the customer an introduction to Dr. Ash Taha with the owner and the
// staff member who pressed it both copied, so the owner always has the introduction in his own inbox.
// The wording is fixed; staff may add one short line. One introduction per request.
import { coaEmail, coaSender } from './coa-delivery';
import { recordChange } from './change-history';
import { referralOwner, referralEmail, referralOf, type RequestReferral } from './owner-referral';
export { referralOwner, referralEmail, referralOf, type RequestReferral };
type Env = Record<string, string | undefined> & { DB: D1Database };
type Actor = { email: string; role: string };

const UUID = /^[a-f0-9-]{36}$/;
const unconfirmed = 'Email status unconfirmed. Check the mail provider before trying again.';
const fail = (message: string, status = 409): never => { throw Object.assign(new Error(message), { status }); };
const text = (v: unknown) => typeof v === 'string' ? v : '';
const clean = (v: string) => v.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '').trim();

export async function referralOwnerEmail(env: Env): Promise<string> {
  try { const row = await env.DB.prepare("SELECT value FROM settings WHERE key='owner_referral_v1'").first<{ value: string }>(); return coaEmail(row ? JSON.parse(row.value)?.email : null) || referralOwner.email; }
  catch { return referralOwner.email; }
}
export async function referToOwner(env: Env, input: { requestId: string; note?: string }, actor: Actor, deps: { fetch?: typeof fetch; now?: () => number } = {}): Promise<{ referral: RequestReferral; data: Record<string, unknown>; status: string }> {
  if (!['owner', 'manager', 'support'].includes(actor.role) || !coaEmail(actor.email)) fail('Referring a customer is not permitted.', 403);
  if (typeof input.requestId !== 'string' || !UUID.test(input.requestId)) fail('Choose an existing request.', 400);
  const key = env.RESEND_API_KEY?.trim(), sender = coaSender(env.COA_EMAIL_FROM || env.ORDER_EMAIL_FROM || 'BIOMOD <contact@trybiomod.com>');
  if (!key || !sender) fail('Store email is not configured on the website.', 503);
  const row = await env.DB.prepare("SELECT data,status FROM requests WHERE id=? AND kind IN ('contact','stock','affiliate')").bind(input.requestId).first<{ data: string; status: string }>();
  if (!row) fail('Request not found.', 404);
  if (row!.status === 'deleted' || row!.status === 'spam') fail('This request is in Deleted or Spam. Restore it first.');
  let data: Record<string, unknown> = {}; try { const v = JSON.parse(row!.data); if (v && typeof v === 'object' && !Array.isArray(v)) data = v; } catch { data = {}; }
  const customer = coaEmail(data.email); if (!customer) fail('This request has no customer email address.', 400);
  const earlier = referralOf(data);
  if (earlier?.status === 'sending') fail(unconfirmed);
  if (earlier?.status === 'accepted') fail(`This customer was already introduced to ${referralOwner.name} on ${new Date(earlier.at).toUTCString()}.`);
  if (await env.DB.prepare("SELECT 1 x FROM request_reply_drafts WHERE request_id=? AND (status='sending' OR send_locked_at IS NOT NULL AND status!='sent')").bind(input.requestId).first()) fail('A reply is sending right now. Wait for it to finish, then refer.');
  const owner = await referralOwnerEmail(env), by = coaEmail(actor.email)!;
  const cc = [...new Set([owner, by])].filter(address => address !== customer);
  let staffName = ''; try { staffName = (await env.DB.prepare('SELECT name FROM staff WHERE email=? AND active=1').bind(by).first<{ name: string | null }>())?.name || ''; } catch { staffName = ''; }
  const note = clean(text(input.note)).slice(0, 600), now = (deps.now || Date.now)(), id = crypto.randomUUID();
  const email = referralEmail({ customerName: text(data.name), staffName, note });
  const referral: RequestReferral = { id, to: customer!, cc, by, note, status: 'sending', at: now };
  // Exact-text claim: simultaneous clicks, or a customer follow-up saved meanwhile, cannot produce two emails.
  const claimed = await env.DB.prepare('UPDATE requests SET data=? WHERE id=? AND data=?').bind(JSON.stringify({ ...data, referral }), input.requestId, row!.data).run();
  if (!claimed.meta.changes) fail('This request changed while you were working. Refresh and try again.');
  let status: RequestReferral['status'] = 'sending';
  try {
    const response = await (deps.fetch || fetch)('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'Idempotency-Key': 'request-referral-' + id }, body: JSON.stringify({ from: sender, to: [customer], cc, reply_to: cc, subject: email.subject, text: email.text, html: email.html }), redirect: 'manual', signal: AbortSignal.timeout(10000) });
    if (response.ok) { const out = await response.json() as { id?: unknown }; if (typeof out.id === 'string' && UUID.test(out.id.toLowerCase())) status = 'accepted'; }
    // Only an explicit rejection proves nothing was sent. Timeouts and server errors stay unknown and locked.
    else if (response.status >= 400 && response.status < 500 && ![408, 409].includes(response.status)) status = 'failed';
  } catch { /* A lost acknowledgement cannot establish whether the email was accepted. */ }
  if (status === 'sending') fail(unconfirmed, 502);
  // A handed-over request is done for the desk: archive it unless it already left the open queue.
  const archive = status === 'accepted' && ['new', 'in_progress', 'reviewed'].includes(row!.status);
  try { await env.DB.prepare(`UPDATE requests SET data=json_set(data,'$.referral.status',?)${archive ? ",status='resolved'" : ''} WHERE id=? AND json_extract(data,'$.referral.id')=?`).bind(status, input.requestId, id).run(); }
  catch { fail(unconfirmed, 502); }
  await recordChange(env.DB, { source: 'admin', actor: by, actorType: 'staff', action: 'request.referral', entityType: 'request', entityId: input.requestId, summary: status === 'accepted' ? `Customer introduced to ${referralOwner.name} by email` : 'Introduction email rejected by the mail provider', status: status === 'accepted' ? 'succeeded' : 'failed', changes: [{ field: 'Introduced to owner', before: null, after: status }] }).catch(() => undefined);
  if (status === 'failed') fail('The email provider rejected the introduction. Nothing was sent. Try again.', 502);
  return { referral: { ...referral, status }, data: { ...data, referral: { ...referral, status } }, status: archive ? 'resolved' : row!.status };
}
