/* Announcement emails v1 (rewards launch, Dec 16 2026): who is on the list, owner approval, the
 * five-minute sender, unsubscribe, and the customer order view's tracking link.
 * Isolated in-memory SQLite built from the real migrations. The mail provider is a local stub. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText, filename);
const root = path.resolve(__dirname, '..');
const sql = new DatabaseSync(':memory:');
for (const name of fs.readdirSync(path.join(root, 'drizzle')).filter(name => name.endsWith('.sql')).sort()) sql.exec(fs.readFileSync(path.join(root, 'drizzle', name), 'utf8'));
class Statement {
  constructor(query, values = []) { this.query = query; this.values = values; }
  bind(...values) { return new Statement(this.query, values); }
  async first() { return sql.prepare(this.query).get(...this.values) || null; }
  async all() { return { results: sql.prepare(this.query).all(...this.values) }; }
  async run() { const result = sql.prepare(this.query).run(...this.values); return { meta: { changes: result.changes } }; }
}
const db = { prepare: query => new Statement(query), async batch(list) { sql.exec('BEGIN'); try { const out = []; for (const s of list) out.push(await s.run()); sql.exec('COMMIT'); return out; } catch (e) { sql.exec('ROLLBACK'); throw e; } } };
global.fetch = async () => { throw new Error('Network is forbidden in this test'); };
const a = require('../lib/announcements.ts');
const { coaHash } = require('../lib/coa-delivery.ts');
const { defaultRewardsRules } = require('../lib/rewards-rules.ts');
const { orderView } = require('../lib/catalog-visibility.ts');
const now = Date.parse('2026-12-16T18:00:00Z');
const order = (email, status, extra = {}) => sql.prepare('INSERT INTO orders(id,owner,request_key,status,data,total,created,updated) VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(), randomUUID(), randomUUID(), status, JSON.stringify({ email, address: { name: 'Pat Example' }, items: [], ...extra }), 1000, now, now);
const store = value => sql.prepare("INSERT INTO settings(key,value) VALUES('store',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify(value));
const sends = () => sql.prepare('SELECT email,status,attempts,provider_id FROM announcement_sends ORDER BY email').all().map(r => ({ ...r }));

(async () => {
  // The email is built from the live rules and says nothing the rules do not.
  const mail = a.rewardsLaunchEmail(defaultRewardsRules, { email: 'pat@example.invalid', name: 'Pat Example' }, randomUUID(), { text: 'Kim C.\nBioMod Customer Care', html: '<p>Kim C.</p>' });
  assert.match(mail.subject, /5% back/);
  assert.match(mail.text, /Hi Pat,/); assert.match(mail.text, /Earn 1 point for every \$1 of products\./); assert.match(mail.text, /20 points = \$1 off\./); assert.match(mail.html, /Pat, it starts today\./); assert.match(mail.html, />5%</); assert.match(mail.html, /point for every \$1 of products/); assert.match(mail.html, /points = \$1 off/); assert.match(mail.html, /\/brand\/biomod-research-by-design-plum-v40\.jpg/); assert.ok(require('node:fs').existsSync('public/brand/biomod-research-by-design-plum-v40.jpg'), 'The email picture ships with the site');
  for (const body of [mail.text, mail.html]) { assert.match(body, /14<?[^<]*<?.*days after payment|14 days after payment/s); assert.match(body, /100 points = \$5 off/); assert.match(body, /up to 30% of the products/); assert.match(body, /account\/orders/); assert.match(body, /\/register/); assert.match(body, /past orders earn points too/); assert.match(body, /Log in/); assert.doesNotMatch(body, /start with your next order/); assert.match(body, /api\/announcements\/unsubscribe\?token=/); assert.match(body, /6625 S Valley View Blvd/); assert.doesNotMatch(body, /peptide/i); }
  const other = a.rewardsLaunchEmail({ ...defaultRewardsRules, pointsPerDollar: 2, pendingDays: 7 }, { email: 'x@example.invalid', name: '<script>' }, randomUUID(), { text: '', html: '' });
  assert.match(other.subject, /10% back/); assert.match(other.text, /Earn 2 points/); assert.match(other.text, /^Hi,/); assert.doesNotMatch(other.html, /<script>/);

  // Who is on the list.
  order('Buyer@Example.invalid', 'delivered'); order('buyer@example.invalid', 'paid'); order('unpaid@example.invalid', 'awaiting_payment'); order('cancelled@example.invalid', 'cancelled');
  order('test@example.invalid', 'paid', { internalTest: true }); order('stopped@example.invalid', 'shipped'); order('recovery-stop@example.invalid', 'paid'); order('offer-stop@example.invalid', 'paid');
  sql.prepare('INSERT INTO crm_contacts(email,owner,name,first_seen,last_seen) VALUES(?,?,?,?,?)').run('member@example.invalid', randomUUID(), 'Member Person', now, now);
  sql.prepare('INSERT INTO crm_contacts(email,owner,name,first_seen,last_seen) VALUES(?,?,?,?,?)').run('asked-a-question@example.invalid', null, 'No Account', now, now);
  const signup = (email, unsubscribed = null) => sql.prepare('INSERT INTO email_signups(email,consent_version,consent_text,unsubscribe_token,created,updated,unsubscribed_at) VALUES(?,?,?,?,?,?,?)').run(email, 'v1', 'text', randomUUID(), now, now, unsubscribed);
  signup('signup@example.invalid'); signup('offer-stop@example.invalid', now);
  sql.prepare("INSERT INTO mail_optouts(email,source,created) VALUES('stopped@example.invalid','announcement',?)").run(now);
  sql.prepare('INSERT INTO checkout_recovery_suppression(recipient_hash,created) VALUES(?,?)').run(await coaHash('recovery-stop@example.invalid'), now);
  const people = await a.announcementRecipients(db);
  assert.deepEqual(people.list.map(r => r.email).sort(), ['buyer@example.invalid', 'member@example.invalid', 'signup@example.invalid'], 'Paying customers, account holders and sign-ups, once each; never unpaid, test, or unsubscribed addresses');
  assert.deepEqual(people.counts, { customers: 4, accounts: 1, signups: 1, optedOut: 3, wholesale: 0 });
  // Wholesale buyers earn no points, so the email does not go to them.
  await require('../lib/rewards.ts').saveNoPointsEmails(db, 'member@example.invalid');
  const trimmed = await a.announcementRecipients(db);
  assert.deepEqual(trimmed.list.map(r => r.email).sort(), ['buyer@example.invalid', 'signup@example.invalid']); assert.equal(trimmed.counts.wholesale, 1); assert.equal(trimmed.counts.optedOut, 3);
  await require('../lib/rewards.ts').saveNoPointsEmails(db, '');
  assert.equal(people.list.find(r => r.email === 'buyer@example.invalid').name, 'Pat Example');

  // Nothing is sent before approval, and approval needs the count the owner saw.
  const env = { DB: db, RESEND_API_KEY: 'test-key', ORDER_EMAIL_FROM: 'BIOMOD <contact@trybiomod.com>' };
  const calls = []; let fail = null;
  const provider = async (url, init) => { calls.push({ url, key: init.headers['Idempotency-Key'], body: JSON.parse(init.body) }); if (fail) return fail(calls.at(-1)); return new Response(JSON.stringify({ id: randomUUID() }), { status: 200 }); };
  store({ rewardsEnabled: true });
  assert.deepEqual(await a.runAnnouncements(env, { now: () => now, fetch: provider }), { sent: 0, failed: 0, skipped: 0 });
  assert.equal(calls.length, 0, 'Not approved: nothing leaves');
  await assert.rejects(a.approveAnnouncement(db, a.REWARDS_LAUNCH, 'owner@example.invalid', 2, now), /list changed to 3 people/);
  assert.equal(sends().length, 0);
  assert.deepEqual(await a.approveAnnouncement(db, a.REWARDS_LAUNCH, 'owner@example.invalid', 3, now), { queued: 3, sent: 0, failed: 0 });
  assert.deepEqual(await a.announcementState(db, a.REWARDS_LAUNCH), { approved: true, approvedBy: 'owner@example.invalid', approvedAt: now, stoppedAt: undefined });

  // Program off or mail not connected: approved mail waits.
  store({ rewardsEnabled: false });
  await a.runAnnouncements(env, { now: () => now, fetch: provider }); assert.equal(calls.length, 0, 'Program off: the email would not be true, so it waits');
  store({ rewardsEnabled: true });
  await a.runAnnouncements({ DB: db }, { now: () => now, fetch: provider }); assert.equal(calls.length, 0, 'No mail key: nothing is attempted');

  // Somebody unsubscribes after approval; one send's outcome is unknown; one succeeds.
  const memberToken = sql.prepare("SELECT token FROM announcement_sends WHERE email='member@example.invalid'").get().token;
  assert.equal(await a.announcementUnsubscribe(db, 'not-a-token', now), false);
  assert.equal(await a.announcementUnsubscribe(db, '00000000-0000-0000-0000-000000000000', now), false, 'The preview link unsubscribes nobody');
  assert.equal(await a.announcementUnsubscribe(db, memberToken, now), true);
  fail = call => { if (call.body.to[0] === 'signup@example.invalid') throw new Error('timeout'); return new Response(JSON.stringify({ id: randomUUID() }), { status: 200 }); };
  assert.deepEqual(await a.runAnnouncements(env, { now: () => now, fetch: provider }), { sent: 1, failed: 0, skipped: 1 });
  assert.deepEqual(calls.map(c => c.body.to[0]).sort(), ['buyer@example.invalid', 'signup@example.invalid']);
  const buyer = calls.find(c => c.body.to[0] === 'buyer@example.invalid');
  assert.equal(buyer.url, 'https://api.resend.com/emails'); assert.match(buyer.body.from, /<contact@trybiomod\.com>$/); assert.equal(buyer.body.reply_to, 'contact@trybiomod.com');
  assert.match(buyer.body.headers['List-Unsubscribe'], /^<https:\/\/trybiomod\.com\/api\/announcements\/unsubscribe\?token=[a-f0-9-]{36}>$/); assert.equal(buyer.body.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert.match(buyer.body.text, /Hi Pat,/);
  // The retry carries the same key, so the provider cannot send twice.
  fail = null; const firstKey = calls.find(c => c.body.to[0] === 'signup@example.invalid').key; calls.length = 0;
  assert.deepEqual(await a.runAnnouncements(env, { now: () => now, fetch: provider }), { sent: 1, failed: 0, skipped: 0 });
  assert.equal(calls.length, 1); assert.equal(calls[0].key, firstKey);
  calls.length = 0; await a.runAnnouncements(env, { now: () => now, fetch: provider }); assert.equal(calls.length, 0, 'Everyone is mailed once');
  assert.deepEqual(sends().map(r => [r.email, r.status]), [['buyer@example.invalid', 'sent'], ['member@example.invalid', 'failed'], ['signup@example.invalid', 'sent']]);
  // Approving again never mails the same person again.
  order('late@example.invalid', 'paid');
  assert.deepEqual(await a.approveAnnouncement(db, a.REWARDS_LAUNCH, 'owner@example.invalid', 3, now), { queued: 1, sent: 2, failed: 1 });
  // A provider that refuses an address closes it; Stop halts the rest.
  fail = () => new Response('{}', { status: 422 });
  assert.deepEqual(await a.runAnnouncements(env, { now: () => now, fetch: provider }), { sent: 0, failed: 1, skipped: 0 });
  order('after-stop@example.invalid', 'paid'); await a.approveAnnouncement(db, a.REWARDS_LAUNCH, 'owner@example.invalid', 4, now);
  await a.stopAnnouncement(db, a.REWARDS_LAUNCH, now); calls.length = 0; fail = null;
  await a.runAnnouncements(env, { now: () => now, fetch: provider }); assert.equal(calls.length, 0, 'Stopped: nothing more leaves');

  // A test goes to the staff member only, marked as a test.
  calls.length = 0; await a.sendRewardsLaunchTest(env, 'Owner@Example.invalid', provider);
  assert.deepEqual(calls[0].body.to, ['owner@example.invalid']); assert.match(calls[0].body.subject, /^\[Test\] /);
  const preview = await a.rewardsLaunchPreview(env); assert.match(preview.html, /back in points/);

  // Customers get a link to the carrier's page, only when it is a real https address.
  const view = orderView({ items: [], tracking: '9400', shipment: { status: 'in_transit', checkedAt: now, trackingUrl: 'https://track.easypost.com/abc', labelUrl: 'https://private.example/label.png' } });
  assert.deepEqual(view.shipment, { status: 'in_transit', checkedAt: now, trackingUrl: 'https://track.easypost.com/abc' }, 'The label itself is never sent to the customer');
  assert.equal(orderView({ items: [], shipment: { status: 'in_transit', trackingUrl: 'javascript:alert(1)' } }).shipment.trackingUrl, undefined);
  console.log('PASS: announcements v1: launch email built from live rules; list of customers, account holders and sign-ups without unsubscribed or test addresses; nothing sent before owner approval, while the program is off, or after Stop; one email per person with retry-safe keys and one-click unsubscribe; test goes to staff only; customer tracking link is https only. Isolated SQLite and a stub mail provider.');
})().catch(error => { console.error(error); process.exit(1); });
