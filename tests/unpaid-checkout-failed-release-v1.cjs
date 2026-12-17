/* An unpaid checkout whose only card attempts failed (Dec 3 2026). A declined order sat unpaid for
 * ten days: checkout refused every new order, the pay page called it a review case, and the sweep
 * kept it because only "no attempt at all" counted as unpaid. Real modules, isolated SQLite,
 * stubbed provider. No network, no real orders. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { DatabaseSync } = require('node:sqlite');
require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText, f);
const root = path.resolve(__dirname, '..');
global.fetch = async () => { throw new Error('Network is forbidden in this test'); };
const expiry = require('../lib/checkout-expiry.ts');
const anet = require('../lib/authorizenet-payments.ts');
const staff = require('./staff-module-fixture.cjs').loadStaffModule();
const { releaseUnpaidOrder, runCheckoutExpiry, releaseReason, UNPAID_HOLD_MS } = expiry;

const sql = new DatabaseSync(':memory:');
sql.exec(`CREATE TABLE orders(id TEXT PRIMARY KEY,owner TEXT,request_key TEXT,status TEXT NOT NULL,data TEXT NOT NULL,total INTEGER NOT NULL,checkout_ref TEXT,checkout_url TEXT,payment_ref TEXT,notification_id TEXT,created INTEGER NOT NULL,updated INTEGER);
  CREATE TABLE inventory_reservations(order_id TEXT,product_id INTEGER,quantity INTEGER);
  CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
  CREATE TABLE rewards(id TEXT PRIMARY KEY,owner TEXT NOT NULL,points INTEGER NOT NULL,reason TEXT NOT NULL,created INTEGER NOT NULL,kind TEXT NOT NULL DEFAULT 'adjust',order_id TEXT,available_at INTEGER);
  CREATE UNIQUE INDEX rewards_order_kind ON rewards(order_id,kind) WHERE order_id IS NOT NULL;`);
class Statement {
  constructor(q, v = []) { this.q = q; this.v = v; }
  bind(...v) { return new Statement(this.q, v); }
  async first() { return sql.prepare(this.q).get(...this.v) || null; }
  async all() { return { results: sql.prepare(this.q).all(...this.v) }; }
  async run() { const r = sql.prepare(this.q).run(...this.v); return { meta: { changes: r.changes } }; }
}
const batches = [];
const shim = actor => ({ prepare: q => new Statement(q), async batch(list) {
  batches.push(actor);
  sql.exec('BEGIN'); try { const out = []; for (const s of list) out.push(await s.run()); sql.exec('COMMIT'); return out; }
  catch (e) { sql.exec('ROLLBACK'); throw e; } } });
const db = shim('system');
const ENVIRONMENT = 'authorizenet:live';
const NOW = 2000000000000;
const OLD = NOW - 10 * 86400000;
const OWNER = 'synthetic-customer';
let n = 0;
function seed({ status = 'awaiting_payment', created = OLD, data = {}, total = 21675 } = {}) {
  const id = '00000000-0000-4000-8000-' + String(++n).padStart(12, '0');
  sql.prepare('INSERT INTO orders(id,owner,status,data,total,checkout_ref,created,updated) VALUES(?,?,?,?,?,?,?,?)')
    .run(id, OWNER, status, JSON.stringify({ environment: ENVIRONMENT, items: [{ id: 753, quantity: 2 }], total, ...data }), total, 'BM' + id.slice(-8), created, created);
  sql.prepare('INSERT INTO inventory_reservations(order_id,product_id,quantity) VALUES(?,?,?)').run(id, 753, 2);
  return sql.prepare('SELECT id,status,data,total,checkout_ref,created,payment_ref,notification_id FROM orders WHERE id=?').get(id);
}
const statusOf = id => sql.prepare('SELECT status FROM orders WHERE id=?').get(id).status;
const heldFor = id => sql.prepare('SELECT COALESCE(SUM(quantity),0) q FROM inventory_reservations WHERE order_id=?').get(id).q;
const savedOf = id => JSON.parse(sql.prepare('SELECT data FROM orders WHERE id=?').get(id).data);

// Provider verdicts as reconcileAnetTransactions produces them.
const failedOnly = { state: 'failed', providerReference: 'ref', onlyUnsuccessfulAttempts: true, message: 'Authorize.net reported an unsuccessful payment attempt.' };
const verdicts = {
  paid: { state: 'paid', providerReference: 'ref', notificationId: 'anet:1', message: 'Paid.' },
  pendingUnderReview: { state: 'pending', providerReference: 'ref', underReview: true, noPaymentFound: false, message: 'Reviewing.' },
  review: { state: 'review', providerReference: 'ref', message: 'Review.' },
  failedWithError: { state: 'failed', providerReference: 'ref', message: 'Authorize.net reported an unsuccessful payment attempt.' },
  failedButFlagOnPending: { state: 'pending', providerReference: 'ref', onlyUnsuccessfulAttempts: true, noPaymentFound: false, message: 'Pending.' },
};
const verifier = verdict => async () => typeof verdict === 'function' ? verdict() : verdict;

(async () => {
  // --- The provider's verdict: only declined, voided, expired or review-declined attempts are conclusive ---
  const order = { id: '00000000-0000-4000-8000-00000000abcd', totalCents: 21675, currency: 'USD' };
  const invoice = anet.anetOrderReference(order.id);
  const attempt = (transId, transactionStatus, extra = {}) => ({ transId, transactionStatus, transactionType: 'authCaptureTransaction', responseCode: '2', order: { invoiceNumber: invoice }, ...extra });
  for (const status of ['declined', 'voided', 'expired', 'failedReview']) {
    const v = anet.reconcileAnetTransactions(order, [attempt('101', status), attempt('102', 'declined')], invoice);
    assert.equal(v.state, 'failed', status);
    assert.equal(v.onlyUnsuccessfulAttempts, true, status + ' took no money');
    assert.equal(releaseReason(v), 'unpaid_checkout_failed_attempts');
  }
  for (const status of ['generalError', 'communicationError', 'settlementError', 'couldNotVoid']) {
    const v = anet.reconcileAnetTransactions(order, [attempt('101', 'declined'), attempt('102', status)], invoice);
    assert.equal(v.state, 'failed', status);
    assert.equal(v.onlyUnsuccessfulAttempts, undefined, status + ' needs a person: the money is not certain');
    assert.equal(releaseReason(v), null, status);
  }
  const mixed = anet.reconcileAnetTransactions(order, [attempt('101', 'declined'), attempt('102', 'FDSPendingReview')], invoice);
  assert.equal(mixed.state, 'pending'); assert.equal(mixed.underReview, true); assert.equal(releaseReason(mixed), null, 'a held attempt beside a decline is never released');
  const captured = anet.reconcileAnetTransactions(order, [attempt('101', 'declined'), attempt('102', 'settledSuccessfully', { responseCode: '1', settleAmount: 216.75 })], invoice);
  assert.equal(captured.state, 'paid'); assert.equal(releaseReason(captured), null);
  const none = anet.reconcileAnetTransactions(order, [], invoice);
  assert.equal(releaseReason(none), 'unpaid_checkout_expired', 'the existing no-attempt release is unchanged');
  // Chase reports "failed" from notifications only, which cannot rule out a later success: never conclusive.
  const chase = require('../lib/chase-payments.ts');
  const chaseRef = chase.chaseOrderReference(order.id);
  const chaseFailed = chase.reconcileChaseNotifications(order, [{ merchantOrderNumber: chaseRef, requestId: chaseRef, orderNotification: { status: 'STATUS_FAILURE' } }], chaseRef);
  assert.equal(chaseFailed.state, 'failed'); assert.equal(releaseReason(chaseFailed), null, 'Chase failures stay with a person');

  // --- releaseUnpaidOrder: failed-only releases and frees the stock ---
  const declined = seed();
  assert.equal(await releaseUnpaidOrder(db, verifier(failedOnly), declined, NOW), true);
  assert.equal(statusOf(declined.id), 'cancelled');
  assert.equal(heldFor(declined.id), 0, 'the reservation is released');
  assert.equal(savedOf(declined.id).releasedReason, 'unpaid_checkout_failed_attempts', 'a distinct reason from a checkout with no attempt');
  assert.equal(savedOf(declined.id).releasedAt, NOW);
  assert.equal(await releaseUnpaidOrder(db, verifier(failedOnly), declined, NOW), false, 'never released twice');
  for (const [name, verdict] of Object.entries(verdicts)) {
    const kept = seed();
    assert.equal(await releaseUnpaidOrder(db, verifier(verdict), kept, NOW), false, name + ' must never be released');
    assert.equal(statusOf(kept.id), 'awaiting_payment', name);
    assert.equal(heldFor(kept.id), 2, name + ': stock stays reserved');
  }
  const thrown = seed();
  await assert.rejects(releaseUnpaidOrder(db, verifier(() => { throw new Error('provider down'); }), thrown, NOW));
  assert.equal(statusOf(thrown.id), 'awaiting_payment', 'a thrown verification cancels nothing');
  assert.equal(heldFor(thrown.id), 2);
  const review = seed({ status: 'review' });
  assert.equal(await releaseUnpaidOrder(db, verifier(failedOnly), review, NOW), false, 'an order held for review stays with a person');

  // --- The sweep clears a ten-day-old declined checkout (the reported case: due 2, released 0, kept 2) ---
  sql.exec('DELETE FROM orders; DELETE FROM inventory_reservations; DELETE FROM settings;');
  const stuck = [seed({ created: NOW - UNPAID_HOLD_MS - 10 * 86400000 }), seed({ created: NOW - UNPAID_HOLD_MS - 9 * 86400000 })];
  const health = await runCheckoutExpiry({ DB: db, AUTHORIZENET_ENVIRONMENT: 'live' }, { now: () => NOW, verify: verifier(failedOnly) });
  assert.deepEqual(health, { status: 'completed', checkedAt: NOW, due: 2, released: 2, kept: 0, failed: 0 });
  for (const o of stuck) { assert.equal(statusOf(o.id), 'cancelled'); assert.equal(heldFor(o.id), 0); }

  // --- Staff "Cancel unpaid order": permission, audited write, plain refusals ---
  const write = fs.readFileSync(path.join(root, 'lib/store-api/admin-write.ts'), 'utf8');
  assert.match(write, /'admin-order-cancel-unpaid': 'orders:reconcile'/, 'reuses the existing re-check-payment permission');
  for (const role of ['owner', 'manager', 'support']) assert.equal(staff.can(role, 'orders:reconcile'), true, role + ' may cancel an unpaid order');
  assert.equal(staff.can('catalog', 'orders:reconcile'), false, 'catalog may not');

  let providerAnswer = failedOnly;
  const originalLoad = Module._load;
  const forbidden = name => () => { throw new Error('Unexpected isolated dependency: ' + name); };
  class TestResponse extends Response {
    static json(value, options = {}) { return new TestResponse(JSON.stringify(value), { ...options, headers: { 'Content-Type': 'application/json', ...options.headers } }); }
  }
  let payVerifications = 0;
  const payVerify = async () => { payVerifications += 1; if (providerAnswer instanceof Error) throw providerAnswer; return providerAnswer; };
  const dependencies = {
    '@/lib/runtime': {
      runtime: () => ({ AUTHORIZENET_ENVIRONMENT: 'live' }), timestamp: () => NOW, database: () => db,
      parse: (value, fallback) => { try { return value ? JSON.parse(value) : fallback; } catch { return fallback; } },
      one: async (query, ...values) => sql.prepare(query).get(...values) || null,
      run: forbidden('runtime run'),
    },
    '@/lib/payments': {
      paymentProvider: () => 'authorizenet', paymentEnvironment: () => ENVIRONMENT,
      createPaymentAdapter: () => ({ provider: 'authorizenet', verifyPayment: async () => { if (providerAnswer instanceof Error) throw providerAnswer; return providerAnswer; } }),
    },
    '@/lib/authorizenet-payments': { createAnetAdapter: () => ({ verifyPayment: payVerify, hostedForm: forbidden('hosted form') }) },
    '@/lib/checkout-expiry': expiry,
    '@/lib/catalog-visibility': require('../lib/catalog-visibility.ts'),
    '@/lib/order-summary': require('../lib/order-summary.ts'),
    '@/lib/auth': { customer: async () => ({ id: OWNER, email: 'fixture@example.invalid' }) },
    '@/lib/guest-checkout': { readGuest: async () => null },
  };
  Module._load = function (name, parent, isMain) {
    if (parent?.filename === path.join(root, 'app/api/store/[action]/route.ts') || parent?.filename.startsWith(path.join(root, 'lib/store-api') + path.sep)) {
      if (name === 'next/server') return { NextResponse: TestResponse };
      if (name === 'next/headers') return { cookies: async () => ({ get: () => undefined }) };
      if (Object.hasOwn(dependencies, name)) return dependencies[name];
      if (name.startsWith('@/lib/store-api/')) return originalLoad.call(this, path.join(root, name.slice(2)), parent, isMain);
      if (name.startsWith('@/')) return new Proxy({}, { get: (_, key) => key === '__esModule' ? true : forbidden(name + ':' + String(key)) });
    }
    return originalLoad.call(this, name, parent, isMain);
  };
  const { adminOrders } = require('../lib/store-api/admin-orders.ts');
  const actor = { email: 'manager@example.invalid', role: 'manager' };
  const cancel = async id => {
    const res = await adminOrders({ action: 'admin-order-cancel-unpaid', b: { id }, actor, auditActor: { source: 'admin', actor: actor.email, actorType: 'staff', action: 'admin-order-cancel-unpaid' },
      auditEnv: () => ({ DB: shim(actor.email) }), run: forbidden('direct write') });
    return { status: res.status, body: await res.json() };
  };
  sql.exec('DELETE FROM orders; DELETE FROM inventory_reservations;');
  batches.length = 0;
  const target = seed();
  providerAnswer = failedOnly;
  let result = await cancel(target.id);
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.match(result.body.message, /cancelled\. .*nothing was charged/);
  assert.equal(statusOf(target.id), 'cancelled'); assert.equal(heldFor(target.id), 0);
  assert.deepEqual(batches, [actor.email], 'the release is written through the audited database as the staff member');
  assert.match((await cancel(target.id)).body.message, /already cancelled/);
  for (const [verdict, words] of [[verdicts.paid, /shows a payment.*Check payment status/], [verdicts.pendingUnderReview, /holding a payment.*Check payment status/],
    [verdicts.review, /need a person.*Check payment status/], [verdicts.failedWithError, /ended with an error.*Check payment status/]]) {
    const kept = seed(); providerAnswer = verdict;
    result = await cancel(kept.id);
    assert.equal(result.status, 409); assert.match(result.body.error, /^Not cancelled/); assert.match(result.body.error, words);
    assert.equal(statusOf(kept.id), 'awaiting_payment'); assert.equal(heldFor(kept.id), 2);
  }
  const outage = seed(); providerAnswer = new Error('timeout');
  result = await cancel(outage.id);
  assert.equal(result.status, 502); assert.match(result.body.error, /nothing was cancelled/); assert.equal(statusOf(outage.id), 'awaiting_payment');
  const paidOrder = seed({ status: 'paid' }); providerAnswer = failedOnly;
  result = await cancel(paidOrder.id);
  assert.equal(result.status, 409); assert.match(result.body.error, /not an unpaid checkout/); assert.equal(statusOf(paidOrder.id), 'paid');
  const foreign = seed({ data: { environment: 'authorizenet:sandbox' } });
  result = await cancel(foreign.id);
  assert.equal(result.status, 409); assert.equal(statusOf(foreign.id), 'awaiting_payment');
  const ui = fs.readFileSync(path.join(root, 'components/store/orders-admin.tsx'), 'utf8');
  assert.match(ui, /canCancelUnpaid = \(o: QueueRow\) => allowed\('orders:reconcile'\) && \['creating', 'awaiting_payment', 'pending'\]\.includes\(o\.status\)/, 'the button shows only on unpaid checkouts');
  assert.match(ui, /ask\('Cancel unpaid order /, 'with a confirm step');

  // --- Pay page: an expired unpaid order is a plain dead end with a way forward, not a review case ---
  const { GET } = require('../app/api/store/[action]/route.ts');
  const pay = async id => {
    payVerifications = 0;
    const req = new Request('https://store.example.invalid/api/store/pay?id=' + id); req.nextUrl = new URL(req.url);
    const response = await GET(req, { params: Promise.resolve({ action: 'pay' }) });
    return { status: response.status, html: await response.text() };
  };
  const expiredPage = r => {
    assert.equal(r.status, 200);
    assert(r.html.includes('This order has expired') && r.html.includes('Nothing was charged.'), r.html);
    assert(r.html.includes('href="/cart">Start a new order') && r.html.includes('href="/account/orders"'));
    assert(!r.html.includes('requires review') && !r.html.includes('<form'));
  };
  const reviewPage = r => { assert.equal(r.status, 400); assert(r.html.includes('This payment requires review.')); assert(!r.html.includes('has expired')); };
  sql.exec('DELETE FROM orders; DELETE FROM inventory_reservations;');
  providerAnswer = failedOnly; expiredPage(await pay(seed().id)); assert.equal(payVerifications, 1, 'expiry is the provider\'s word, not the clock\'s');
  providerAnswer = { state: 'pending', providerReference: 'ref', noPaymentFound: true, message: 'No payment found.' }; expiredPage(await pay(seed().id));
  const released = seed(); await releaseUnpaidOrder(db, verifier(failedOnly), released, NOW);
  expiredPage(await pay(released.id)); assert.equal(payVerifications, 0, 'a released order was already verified');
  // The stricter message stays for the genuinely risky cases.
  providerAnswer = verdicts.failedWithError; reviewPage(await pay(seed().id));
  providerAnswer = verdicts.review; const held = await pay(seed().id); assert(held.html.includes('being reviewed. Please do not pay again'));
  providerAnswer = verdicts.pendingUnderReview; assert((await pay(seed().id)).html.includes('being reviewed. Please do not pay again'));
  reviewPage(await pay(seed({ data: { environment: 'authorizenet:sandbox' } }).id)); assert.equal(payVerifications, 0, 'environment mismatch never reaches the provider');
  reviewPage(await pay(seed({ status: 'review' }).id));
  const manual = seed({ status: 'cancelled' }); reviewPage(await pay(manual.id));
  Module._load = originalLoad;
  console.log('PASS: failed-only Authorize.net attempts release an unpaid checkout and its stock (distinct reason); paid, held, review, error-status, Chase and thrown verdicts never do; the sweep clears the stuck case; staff Cancel unpaid order is provider-verified, audited and explains refusals; the pay page shows a plain expired page only when no money exists. Isolated SQLite, no network.');
})().catch(error => { console.error(error); process.exitCode = 1; });
