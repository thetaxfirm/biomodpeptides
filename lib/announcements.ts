// Announcement emails (owner, Dec 16 2026): "send out an email to everybody ... show me the email
// before you send it out". Nothing here sends by itself. An owner approves a campaign in Admin >
// Rewards after reading the exact email; the five-minute job then sends a few at a time, once per
// address, with an unsubscribe link in every email. Stopping it is one press.
import { coaEmail, coaSender, coaHash } from './coa-delivery';
import { customerCare, customerMailFrom } from './customer-mail';
import { pointsValueCents, rewardsRules, type RewardsRules } from './rewards-rules';
import { noPointsEmails } from './rewards';
import { storeLocations } from './store-locations';

export const REWARDS_LAUNCH = 'rewards-launch-v1';
const stateKey = (campaign: string) => 'announcement_' + campaign.replaceAll('-', '_');
export const PER_RUN = 20;
const MAX_ATTEMPTS = 3;
const ORIGIN = 'https://trybiomod.com';
type Env = { DB: D1Database; RESEND_API_KEY?: string; ORDER_EMAIL_FROM?: string };
type Recipient = { email: string; name: string };
export type AnnouncementState = { approved: boolean; approvedBy?: string; approvedAt?: number; stoppedAt?: number };

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const firstName = (name: string) => { const first = name.trim().split(/\s+/)[0] || ''; return /^\p{L}[\p{L}'-]{1,29}$/u.test(first) ? first : ''; };
const address = () => { const l = storeLocations[0]; return l ? [l.street, l.suite, l.city + ', ' + l.region + ' ' + l.postalCode].filter(Boolean).join(', ') : ''; };
export const announcementUnsubscribeUrl = (token: string) => ORIGIN + '/api/announcements/unsubscribe?token=' + token;

/** The rewards launch email, built from the live rules so the email can never promise other numbers. */
export function rewardsLaunchEmail(rules: RewardsRules, to: Recipient, token: string, signature: { text: string; html: string }) {
  const percent = Math.round(rules.pointsPerDollar / rules.pointsPerDollarOff * 1000) / 10;
  const hundred = '$' + (pointsValueCents(rules.minimumRedeem, rules) / 100).toFixed(0);
  const hello = firstName(to.name) ? 'Hi ' + firstName(to.name) + ',' : 'Hi,';
  const earn = 'Earn ' + rules.pointsPerDollar + (rules.pointsPerDollar === 1 ? ' point' : ' points') + ' for every $1 of products.';
  const spend = rules.pointsPerDollarOff + ' points = $1 off. That is ' + percent + '% back.';
  const ready = 'Points are ready ' + rules.pendingDays + ' days after payment. Use ' + rules.minimumRedeem + ' or more at checkout (' + rules.minimumRedeem + ' points = ' + hundred + ' off).';
  const account = 'Your account shows every order: what you bought, where it is, and its tracking number.';
  const fresh = 'No account yet? Create one with the email you ordered with. Your past orders appear once you confirm it.';
  const past = 'Bought from us before? Your past orders earn points too. Log in and they are waiting.';
  const unsubscribe = announcementUnsubscribeUrl(token);
  const cap = 'Points cover up to ' + rules.maxPercentOfItems + '% of the products in an order.';
  const subject = 'BIOMOD Rewards is live: ' + percent + '% back in points';
  const text = [hello, '', 'BIOMOD Rewards starts today.', '', '- ' + earn, '- ' + spend, '- ' + ready, '- ' + cap, '', account, '', 'Log in to my account: ' + ORIGIN + '/account/orders', '', fresh, 'Create my account: ' + ORIGIN + '/register', '', past, '', signature.text, '', 'BIOMOD, ' + address(), 'Stop these emails: ' + unsubscribe].join('\n');
  // v2 (owner, Dec 16 2026: "make the email badass"): the store's own plum and gold, the home page
  // picture on top, the percent as the headline. Tables and inline styles only, so mail apps keep it.
  const plum = '#2b1231', deep = '#190a1c', panel = '#3a1a41', gold = '#dbb481', cream = '#fbf1ea', soft = '#d3c1d6', quiet = '#a892ad';
  const font = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif";
  const starts = firstName(to.name) ? firstName(to.name) + ', it starts today.' : 'It starts today.';
  const fact = (figure: string | number, caption: string) => '<td width="33%" valign="top" align="center" style="padding:0 6px"><div style="' + font + ';font-size:44px;line-height:1;font-weight:800;color:' + gold + '">' + esc(figure) + '</div><div style="' + font + ';font-size:13px;line-height:1.4;color:' + soft + ';padding-top:8px">' + esc(caption) + '</div></td>';
  const html = '<div style="background:' + deep + ';padding:24px 12px">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + plum + '" style="max-width:600px;margin:0 auto;background:' + plum + ';border-radius:14px;overflow:hidden">'
    + '<tr><td><a href="' + ORIGIN + '"><img src="' + ORIGIN + '/brand/biomod-research-by-design-plum-v40.jpg" width="600" alt="BIOMOD. Research, by design." style="display:block;width:100%;height:auto;border:0;color:' + cream + ';' + font + ';font-size:22px;font-weight:bold"></a></td></tr>'
    + '<tr><td align="center" style="padding:30px 24px 0">'
    + '<div style="' + font + ';font-size:13px;line-height:1;letter-spacing:4px;font-weight:bold;color:' + gold + '">BIOMOD REWARDS</div>'
    + '<div style="' + font + ';font-size:128px;line-height:1;font-weight:800;letter-spacing:-3px;color:' + cream + ';padding-top:14px">' + percent + '%</div>'
    + '<div style="' + font + ';font-size:30px;line-height:1.15;font-weight:800;color:' + gold + ';padding-top:4px">back in points</div>'
    + '<div style="' + font + ';font-size:17px;line-height:1.4;color:' + cream + ';padding-top:14px">' + esc(starts) + '</div>'
    + '</td></tr>'
    + '<tr><td style="padding:34px 18px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
    + fact(rules.pointsPerDollar, (rules.pointsPerDollar === 1 ? 'point' : 'points') + ' for every $1 of products')
    + fact(rules.pointsPerDollarOff, (rules.pointsPerDollarOff === 1 ? 'point' : 'points') + ' = $1 off')
    + fact(rules.pendingDays, (rules.pendingDays === 1 ? 'day' : 'days') + ' after payment, points are ready')
    + '</tr></table></td></tr>'
    + '<tr><td align="center" style="padding:26px 28px 0;' + font + ';font-size:14px;line-height:1.55;color:' + soft + '">Use ' + rules.minimumRedeem + ' points or more at checkout. ' + rules.minimumRedeem + ' points = ' + hundred + ' off.<br>' + esc(cap) + '</td></tr>'
    + '<tr><td style="padding:30px 18px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + panel + '" style="background:' + panel + ';border-radius:12px"><tr><td align="center" style="padding:30px 22px">'
    + '<div style="' + font + ';font-size:26px;line-height:1.2;font-weight:800;color:' + cream + '">Every order, tracked.</div>'
    + '<div style="' + font + ';font-size:16px;line-height:1.5;color:' + soft + ';padding-top:10px">Your account shows what you bought, where it is, and its tracking number.</div>'
    + '<div style="padding-top:22px"><a href="' + ORIGIN + '/account/orders" style="display:inline-block;background:' + gold + ';color:#2b1030;' + font + ';font-size:17px;font-weight:800;text-decoration:none;padding:15px 30px;border-radius:8px">Log in to my account</a></div>'
    + '<div style="' + font + ';font-size:14px;line-height:1.55;color:' + soft + ';padding-top:22px">' + esc(fresh) + '</div>'
    + '<div style="padding-top:8px"><a href="' + ORIGIN + '/register" style="' + font + ';font-size:15px;font-weight:bold;color:' + gold + '">Create my account</a></div>'
    + '</td></tr></table></td></tr>'
    + '<tr><td align="center" style="padding:28px 24px 0;' + font + ';font-size:17px;line-height:1.4;font-weight:bold;color:' + cream + '">Bought from us before?<br><span style="color:' + gold + '">Your past orders earn points too.</span></td></tr>'
    + '<tr><td align="center" style="padding:8px 24px 0;' + font + ';font-size:15px;line-height:1.5;color:' + soft + '">Log in and they are waiting.</td></tr>'
    + '<tr><td align="center" style="padding:14px 24px 26px;' + font + ';font-size:14px;line-height:1.5;color:' + soft + '">' + signature.html + '</td></tr>'
    + '<tr><td align="center" bgcolor="' + deep + '" style="background:' + deep + ';padding:18px 24px 6px;' + font + ';font-size:12px;line-height:1.6;color:' + quiet + '">BIOMOD, ' + esc(address()) + '<br><a href="' + esc(unsubscribe) + '" style="color:' + quiet + '">Stop these emails</a></td></tr>'
    + '</table></div>';
  return { subject, text, html, unsubscribe };
}

/**
 * Everybody the store may write to: people with a paid order, account holders, and people who signed
 * up for emails. Never an address that unsubscribed from any store mailing, and never a test order.
 */
export async function announcementRecipients(db: D1Database): Promise<{ list: Recipient[]; counts: { customers: number; accounts: number; signups: number; optedOut: number; wholesale: number } }> {
  const found = new Map<string, Recipient>();
  const add = (email: unknown, name: unknown) => { const clean = coaEmail(typeof email === 'string' ? email.trim().toLowerCase() : ''); if (clean && clean.length >= 6 && !found.has(clean)) found.set(clean, { email: clean, name: typeof name === 'string' ? name.slice(0, 100) : '' }); };
  const customers = (await db.prepare("SELECT lower(trim(json_extract(data,'$.email'))) email,MAX(json_extract(data,'$.address.name')) name FROM orders WHERE status IN ('paid','labeling','shipped','delivered') AND COALESCE(json_extract(data,'$.internalTest'),0)=0 AND json_extract(data,'$.email') IS NOT NULL GROUP BY 1 LIMIT 5000").all<{ email: string; name: string | null }>()).results;
  customers.forEach(r => add(r.email, r.name));
  const afterCustomers = found.size;
  const accounts = (await db.prepare('SELECT email,name FROM crm_contacts WHERE owner IS NOT NULL LIMIT 5000').all<{ email: string; name: string }>()).results;
  accounts.forEach(r => add(r.email, r.name));
  const afterAccounts = found.size;
  const signups = (await db.prepare('SELECT email FROM email_signups WHERE unsubscribed_at IS NULL LIMIT 5000').all<{ email: string }>()).results;
  signups.forEach(r => add(r.email, ''));
  const total = found.size;
  const out = new Set<string>();
  (await db.prepare('SELECT email FROM mail_optouts').all<{ email: string }>()).results.forEach(r => out.add(r.email));
  (await db.prepare('SELECT email FROM email_signups WHERE unsubscribed_at IS NOT NULL').all<{ email: string }>()).results.forEach(r => out.add(r.email));
  const recovery = new Set((await db.prepare('SELECT recipient_hash FROM checkout_recovery_suppression').all<{ recipient_hash: string }>()).results.map(r => r.recipient_hash));
  // Wholesale buyers earn no points, so the email that promises points does not go to them.
  const wholesale = new Set(await noPointsEmails(db));
  let skippedWholesale = 0;
  const list: Recipient[] = [];
  for (const recipient of found.values()) {
    if (out.has(recipient.email)) continue;
    if (wholesale.has(recipient.email)) { skippedWholesale++; continue; }
    if (recovery.size && recovery.has(await coaHash(recipient.email))) continue;
    list.push(recipient);
  }
  return { list, counts: { customers: afterCustomers, accounts: afterAccounts - afterCustomers, signups: total - afterAccounts, optedOut: total - list.length - skippedWholesale, wholesale: skippedWholesale } };
}

export async function announcementState(db: D1Database, campaign: string): Promise<AnnouncementState> {
  try { const row = await db.prepare('SELECT value FROM settings WHERE key=?').bind(stateKey(campaign)).first<{ value: string }>(); const state = row ? JSON.parse(row.value) : null; return state && typeof state === 'object' ? { approved: state.approved === true, approvedBy: state.approvedBy, approvedAt: state.approvedAt, stoppedAt: state.stoppedAt } : { approved: false }; }
  catch { return { approved: false }; }
}
const saveState = (db: D1Database, campaign: string, state: AnnouncementState) => db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(stateKey(campaign), JSON.stringify(state)).run();

export async function announcementProgress(db: D1Database, campaign: string) {
  const rows = (await db.prepare('SELECT status,COUNT(*) n FROM announcement_sends WHERE campaign=? GROUP BY status').bind(campaign).all<{ status: string; n: number }>()).results;
  const count = (status: string) => rows.find(r => r.status === status)?.n || 0;
  return { queued: count('queued'), sent: count('sent'), failed: count('failed') };
}

/** Owner approval: queue today's list once and let the job send it. Refuses if the list changed since the owner saw the count. */
export async function approveAnnouncement(db: D1Database, campaign: string, actor: string, expectedCount: unknown, now: number) {
  const { list } = await announcementRecipients(db);
  if (!Number.isSafeInteger(expectedCount) || expectedCount !== list.length) throw new Error('The list changed to ' + list.length + ' people. Review the count and approve again.');
  if (!list.length) throw new Error('Nobody is on the list.');
  for (let i = 0; i < list.length; i += 50) await db.batch(list.slice(i, i + 50).map(r => db.prepare("INSERT OR IGNORE INTO announcement_sends(campaign,email,name,token,created,updated) VALUES(?,?,?,?,?,?)").bind(campaign, r.email, r.name, crypto.randomUUID(), now, now)));
  await saveState(db, campaign, { approved: true, approvedBy: actor, approvedAt: now });
  return announcementProgress(db, campaign);
}
export async function stopAnnouncement(db: D1Database, campaign: string, now: number) {
  const state = await announcementState(db, campaign);
  await saveState(db, campaign, { ...state, approved: false, stoppedAt: now });
}

async function post(env: Env, payload: Record<string, unknown>, idempotency: string, request: typeof fetch) {
  const response = await request('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json', 'Idempotency-Key': idempotency }, body: JSON.stringify(payload), redirect: 'manual', signal: AbortSignal.timeout(15000) });
  const body = await response.json().catch(() => ({})) as { id?: string };
  return { ok: response.ok && typeof body.id === 'string', id: body.id || null, permanent: response.status >= 400 && response.status < 500 && ![408, 429].includes(response.status) };
}
async function mailIdentity(env: Env) {
  const sender = coaSender(env.ORDER_EMAIL_FROM || 'BIOMOD <contact@trybiomod.com>');
  if (!sender || !env.RESEND_API_KEY?.trim()) return null;
  const care = await customerCare(env);
  const replyTo = /<([^<>]+)>/.exec(sender)?.[1] || sender;
  return { from: customerMailFrom(sender, care.displayName), replyTo, signature: { text: care.signatureText, html: care.signatureHtml } };
}
const storeRules = async (db: D1Database) => { const row = await db.prepare("SELECT value FROM settings WHERE key='store'").first<{ value: string }>(); let stored: Record<string, any> = {}; try { stored = JSON.parse(row?.value || '{}'); } catch { } return { enabled: stored.rewardsEnabled === true, rules: rewardsRules(stored.rewards) }; };

/** What the owner reads before approving: the exact email, addressed to a sample name. */
export async function rewardsLaunchPreview(env: Env) {
  const { rules } = await storeRules(env.DB);
  const care = await customerCare(env);
  return rewardsLaunchEmail(rules, { email: 'customer@example.com', name: '' }, '00000000-0000-0000-0000-000000000000', { text: care.signatureText, html: care.signatureHtml });
}
/** One copy to the signed-in staff member only. Marked as a test in the subject. */
export async function sendRewardsLaunchTest(env: Env, to: string, request: typeof fetch = fetch) {
  const identity = await mailIdentity(env); const recipient = coaEmail(to.trim().toLowerCase());
  if (!identity || !recipient) throw new Error('Store email is not connected.');
  const { rules } = await storeRules(env.DB);
  const mail = rewardsLaunchEmail(rules, { email: recipient, name: '' }, '00000000-0000-0000-0000-000000000000', identity.signature);
  const sent = await post(env, { from: identity.from, to: [recipient], reply_to: identity.replyTo, subject: '[Test] ' + mail.subject, text: mail.text, html: mail.html }, 'biomod-' + REWARDS_LAUNCH + '-test-' + crypto.randomUUID(), request);
  if (!sent.ok) throw new Error('The mail provider did not accept the test email.');
  return true;
}

/** Five-minute job. Sends nothing unless an owner approved the campaign and the program is on. */
export async function runAnnouncements(env: Env, deps: { now?: () => number; fetch?: typeof fetch } = {}) {
  const now = (deps.now || Date.now)(), request = deps.fetch || fetch, campaign = REWARDS_LAUNCH;
  const counters = { sent: 0, failed: 0, skipped: 0 };
  if (!(await announcementState(env.DB, campaign)).approved) return counters;
  const { enabled, rules } = await storeRules(env.DB);
  const identity = await mailIdentity(env);
  if (!enabled || !identity) return counters;
  const rows = (await env.DB.prepare("SELECT email,name,token FROM announcement_sends WHERE campaign=? AND status='queued' AND attempts<? ORDER BY created,email LIMIT ?").bind(campaign, MAX_ATTEMPTS, PER_RUN).all<{ email: string; name: string; token: string }>()).results;
  for (const row of rows) {
    const mark = (status: string, id: string | null = null) => env.DB.prepare('UPDATE announcement_sends SET status=?,provider_id=COALESCE(?,provider_id),updated=? WHERE campaign=? AND email=?').bind(status, id, now, campaign, row.email).run();
    // Somebody who unsubscribed after the list was approved is never mailed.
    if (await env.DB.prepare('SELECT 1 FROM mail_optouts WHERE email=? UNION ALL SELECT 1 FROM email_signups WHERE email=? AND unsubscribed_at IS NOT NULL').bind(row.email, row.email).first()) { await mark('failed'); counters.skipped++; continue; }
    // Count the attempt before sending; a retry carries the same idempotency key, so the provider sends once.
    await env.DB.prepare('UPDATE announcement_sends SET attempts=attempts+1,updated=? WHERE campaign=? AND email=?').bind(now, campaign, row.email).run();
    const mail = rewardsLaunchEmail(rules, row, row.token, identity.signature);
    try {
      const sent = await post(env, { from: identity.from, to: [row.email], reply_to: identity.replyTo, subject: mail.subject, text: mail.text, html: mail.html, headers: { 'List-Unsubscribe': '<' + mail.unsubscribe + '>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }, 'biomod-' + campaign + '-' + row.token, request);
      if (sent.ok) { await mark('sent', sent.id); counters.sent++; }
      else if (sent.permanent) { await mark('failed'); counters.failed++; }
    } catch { /* outcome unknown: stays queued and is retried with the same key */ }
  }
  // Anything that used up its attempts is closed, so the queue always drains.
  await env.DB.prepare("UPDATE announcement_sends SET status='failed',updated=? WHERE campaign=? AND status='queued' AND attempts>=?").bind(now, campaign, MAX_ATTEMPTS).run();
  return counters;
}

/** One-click unsubscribe from an announcement. The address is never mailed again by any store mailing. */
export async function announcementUnsubscribe(db: D1Database, token: string, now: number): Promise<boolean> {
  if (!/^[a-f0-9-]{36}$/.test(token) || /^0{8}-/.test(token)) return false;
  const row = await db.prepare('SELECT email FROM announcement_sends WHERE token=?').bind(token).first<{ email: string }>();
  if (!row) return false;
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO mail_optouts(email,source,created) VALUES(?,'announcement',?)").bind(row.email, now),
    db.prepare('UPDATE email_signups SET unsubscribed_at=COALESCE(unsubscribed_at,?),updated=? WHERE email=?').bind(now, now, row.email),
  ]);
  return true;
}
