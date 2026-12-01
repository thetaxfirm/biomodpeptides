// "Request by email" on the production build with real local D1. Synthetic, non-laboratory PDF fixtures;
// the mail provider is intercepted. Proves: no customer email, every request saved for the reply desk,
// earlier private links still serve the verified original, bad/expired links fail.
import { migrationStatements } from './sql-migration-fixture.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { Miniflare, Log, LogLevel } from 'miniflare';
const require = createRequire(import.meta.url);
const registry = require('./fixtures/coa-originals-v1.cjs');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), built = path.join(root, 'dist/server');
const config = JSON.parse(await fs.readFile(path.join(built, 'wrangler.json'), 'utf8'));
const files = (await fs.readdir(built, { recursive: true })).filter(n => /\.(?:m?js)$/.test(n));
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'trybiomod-coa-link-'));
const origin = 'https://trybiomod.com', key = 'isolated-provider-fixture-not-a-real-secret';
const sent = []; let providerOk = true, forbidden = 0;
const mf = new Miniflare({
  name: 'isolated-coa-link', cf: false, modulesRoot: built,
  modules: [config.main, ...files.filter(n => n !== config.main)].map(n => ({ type: 'ESModule', path: path.join(built, n) })),
  compatibilityDate: config.compatibility_date, compatibilityFlags: config.compatibility_flags,
  bindings: { RESEND_API_KEY: key, ORDER_EMAIL_FROM: 'BIOMOD Fixture <no-reply@example.invalid>', SUPABASE_URL: 'https://identity.example.invalid', SUPABASE_ANON_KEY: 'isolated' },
  d1Databases: { DB: 'isolated-coa-link' }, d1Persist: path.join(temporary, 'd1'),
  outboundService: async request => {
    if (request.url !== 'https://api.resend.com/emails' || request.method !== 'POST') { forbidden++; throw Error('Unexpected outbound ' + request.url); }
    assert.equal(request.headers.get('authorization'), 'Bearer ' + key);
    sent.push({ key: request.headers.get('idempotency-key'), ...(await request.json()) });
    return providerOk ? Response.json({ id: 'fixture' }) : new Response('{}', { status: 500 });
  },
  log: new Log(LogLevel.ERROR),
});
const post = async (body, headers = {}) => { const r = await mf.dispatchFetch(origin + '/api/coa-link', { method: 'POST', headers: { origin, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.' + (headers.ip || 1), ...headers }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
const linkIn = mail => /https:\/\/trybiomod\.com(\/api\/coa-file\/[a-f0-9-]{36}\.[a-f0-9]{64})/.exec(mail.text)[1];
try {
  await mf.ready; const DB = await mf.getD1Database('DB');
  for (const name of (await fs.readdir(path.join(root, 'drizzle'))).filter(n => n.endsWith('.sql')).sort()) await DB.batch(migrationStatements(await fs.readFile(path.join(root, 'drizzle', name), 'utf8')).map(s => DB.prepare(s)));
  await DB.batch(registry.reports.map(r => DB.prepare('INSERT INTO coa_original_reports VALUES(?,?,1)').bind(r.sha256, JSON.stringify(r))));
  const heatR30 = registry.reports.find(r => r.productId === 745);
  // Owner rule (Dec 1 2026): the customer is emailed nothing. Every request is saved for the reply desk.
  const saved = async email => { const row = await DB.prepare("SELECT data,status FROM requests WHERE kind='contact' AND json_extract(data,'$.email')=?").bind(email).first(); return row && { status: row.status, ...JSON.parse(row.data) }; };
  let r = await post({ productId: 745, email: '  Buyer@Example.invalid ', lot: ' lot: 102-30-0001 ' });
  assert.equal(r.status, 202, JSON.stringify(r.body)); assert.equal(r.body.review, true); assert.match(r.body.message, /Our team will check lot 102-30-0001 and email you its COA/);
  assert.equal(sent.length, 0, 'A matched lot sends the customer nothing');
  let desk = await saved('buyer@example.invalid');
  assert.equal(desk.status, 'new'); assert.equal(desk.origin, 'coa-link'); assert.equal(desk.labelLot, '102-30-0001'); assert.match(desk.message, /The report on file for lot 102-30-0001 is HEAT-R 30mg \(30mg\)\. Nothing was sent automatically/);
  assert(!/retatrutide/i.test(JSON.stringify(desk)), 'Compound name never appears in the saved request');
  // A 30mg lot typed on the 20mg page: the desk note names the report that belongs to the vial's lot.
  r = await post({ productId: 1389, email: 'expo@example.invalid', lot: '102 30 0001' }, { ip: 20 }); assert.equal(r.status, 202, JSON.stringify(r.body));
  desk = await saved('expo@example.invalid'); assert.equal(desk.pageProductId, 1389); assert.match(desk.message, /is HEAT-R 30mg \(30mg\)/);
  // A lot with no report on file is saved the same way.
  r = await post({ productId: 1389, email: 'unknown@example.invalid', lot: '999-20-0001' }, { ip: 21 });
  assert.equal(r.status, 202); assert.match(r.body.message, /check lot 999-20-0001/);
  desk = await saved('unknown@example.invalid'); assert.equal(desk.status, 'new'); assert.equal(desk.labelLot, '999-20-0001'); assert.match(desk.message, /No report for lot 999-20-0001 is on file/);
  // The lot is required.
  r = await post({ productId: 745, email: 'nolot@example.invalid' }, { ip: 22 }); assert.equal(r.status, 400); assert.match(r.body.error, /lot number printed on your vial/);
  // A product with no COA on request saves nothing.
  r = await post({ productId: 784, email: 'third@example.invalid', lot: '205-10-0001' }, { ip: 3 }); assert.equal(r.status, 404); assert.match(r.body.error, /cannot be sent by email yet/); assert.equal(await saved('third@example.invalid'), null);
  // Validation and cross-site protection.
  assert.equal((await post({ productId: 745, email: 'not-an-email', lot: '102-30-0001' }, { ip: 4 })).status, 400);
  assert.equal((await post({ productId: 745, email: 'x@example.invalid', lot: '102-30-0001' }, { origin: 'https://evil.example', ip: 5 })).status, 403);
  for (const [index, lot] of ['102/30/0001', '102.30.0001', '<b>102300001</b>'].entries()) {
    r = await post({ productId: 745, email: `invalid-${index}@example.invalid`, lot }, { ip: 50 + index }); assert.equal(r.status, 400);
  }
  // Rate limit per email address.
  let last; for (let i = 0; i < 5; i++) last = await post({ productId: 745, email: 'repeat@example.invalid', lot: '102-30-0001' }, { ip: 10 + i });
  assert.equal(last.status, 429);
  assert.equal((await DB.prepare("SELECT COUNT(*) n FROM requests WHERE kind='coa_link'").first()).n, 0, 'No new private link is created');
  // A link emailed before the rule still opens the exact verified original; tampered, unknown and expired links fail.
  const id = crypto.randomUUID(), secret = 'a'.repeat(64), link = `/api/coa-file/${id}.${secret}`;
  await DB.prepare("INSERT INTO requests(id,owner,kind,data,status,created) VALUES(?,?,?,?,?,?)").bind(id, null, 'coa_link', JSON.stringify({ productId: heatR30.productId, lot: heatR30.lot, sha256: heatR30.sha256, tokenHash: createHash('sha256').update(secret).digest('hex'), expires: Date.now() + 86400000, opens: 0 }), 'sent', Date.now()).run();
  const file = await mf.dispatchFetch(origin + link);
  assert.equal(file.status, 200); assert.equal(file.headers.get('content-type'), 'application/pdf'); assert.match(file.headers.get('x-robots-tag'), /noindex/);
  assert.equal(createHash('sha256').update(Buffer.from(await file.arrayBuffer())).digest('hex'), heatR30.sha256, 'Served bytes are the original report');
  for (const bad of [`/api/coa-file/${id}.${'0'.repeat(64)}`, `/api/coa-file/${crypto.randomUUID()}.${secret}`, '/api/coa-file/nonsense']) assert.equal((await mf.dispatchFetch(origin + bad)).status, 404);
  await DB.prepare("UPDATE requests SET data=json_set(data,'$.expires',1) WHERE id=?").bind(id).run();
  assert.equal((await mf.dispatchFetch(origin + link)).status, 404, 'Expired link refused');
  assert.equal(sent.length, 0, 'No customer email at any point'); assert.equal(forbidden, 0);
  console.log('PASS: built Worker Request by email (owner rule Dec 1 2026): every request is saved for the reply desk with the report on file named, the customer is emailed nothing, no new private link is created, earlier links still serve the verified original, tampered/unknown/expired links refused, no-COA product saves nothing, validation, origin guard and per-email rate limit. Synthetic fixtures only.');
} finally { await mf.dispose(); await fs.rm(temporary, { recursive: true, force: true }); }
