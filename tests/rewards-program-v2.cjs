/* Rewards program v2 (rebuilt on the live checkout, Dec 16 2026): rules, checkout redemption, earning on
 * confirmed payment, automatic return of points from a cancelled checkout, guest orders that join an
 * account, and the admin rules API. Isolated in-memory SQLite; payment, auth and email are mocked. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { randomUUID } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX },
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
const db = {
  prepare: query => new Statement(query),
  async batch(statements) {
    sql.exec('BEGIN');
    try { const results = []; for (const statement of statements) results.push(await statement.run()); sql.exec('COMMIT'); return results; }
    catch (error) { sql.exec('ROLLBACK'); throw error; }
  },
};
const DAY = 86400000;
let clock = Date.parse('2026-10-12T18:00:00Z');
const env = { FIXED_TAX_RATE: '8.375', FIXED_TAX_STATE: 'NV' };
const runtime = {
  runtime: () => env, database: () => db, timestamp: () => clock, uid: randomUUID,
  parse: (value, fallback) => { try { return value ? JSON.parse(value) : fallback; } catch { return fallback; } },
  all: async (query, ...values) => (await db.prepare(query).bind(...values).all()).results,
  one: async (query, ...values) => db.prepare(query).bind(...values).first(),
  run: async (query, ...values) => db.prepare(query).bind(...values).run(),
  setting: async (key, fallback) => { const row = sql.prepare('SELECT value FROM settings WHERE key=?').get(key); return row ? JSON.parse(row.value) : fallback; },
};
const paymentRequests = [];
let verification = { state: 'pending', providerReference: null, noPaymentFound: true };
let checkoutEmail = 'reward-a@example.invalid';
const paymentsMock = {
  paymentEnvironment: () => 'isolated', paymentReturnUrl: () => 'https://example.invalid/return',
  getPaymentStatus: () => ({ state: 'ready', checkoutEnabled: true }), paymentProvider: () => 'isolated',
  createPaymentAdapter: () => ({ getStatus: () => ({ checkoutEnabled: true }), reference: id => 'isolated-' + id,
    createCheckout: async order => { paymentRequests.push(order); return { providerReference: 'isolated-' + order.id, url: '/isolated-payment/' + order.id }; },
    verifyPayment: async order => ({ ...verification, ...(verification.state === 'paid' ? { providerReference: 'txn-' + order.id.slice(0, 8), notificationId: 'isolated:' + order.id } : {}) }) }),
};
const originalLoad = Module._load;
global.fetch = async () => { throw new Error('Network is forbidden in this test'); };
Module._load = function(request, parent, isMain) {
  if (parent?.filename.endsWith('/lib/checkout.ts') || parent?.filename.endsWith('/lib/commerce.ts') || parent?.filename.endsWith('/lib/checkout-expiry.ts')) {
    if (request === './runtime') return runtime;
    if (request === './auth') return { customer: async () => ({ email: checkoutEmail }) };
    if (request === './easypost') return { easypostReady: () => false, carrierShippingOptions: async () => { throw new Error('Shipping network must not be called'); } };
    if (request === './payments') return paymentsMock;
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { products } = require('../lib/catalog.ts');
const rewards = require('../lib/rewards.ts');
const { issueQuote, checkout, reconcile } = require('../lib/checkout.ts');
const { releaseUnpaidOrder } = require('../lib/checkout-expiry.ts');
const { recoveryAmounts } = require('../lib/checkout-recovery.ts');
const { orderView } = require('../lib/catalog-visibility.ts');
const { can } = require('../lib/staff.ts');
const { anetOrderDetails, orderEmailHtml } = require('../lib/order-summary.ts');
const bpc = products.find(product => product.slug === 'bpc-157-10mg');
assert(bpc, 'An existing product identity is used only as an isolated fixture');
const address = { name: 'Isolated fixture', line1: '1 Example Road', line2: '', city: 'Las Vegas', state: 'NV', zip: '89101', country: 'US', phone: '7025550100' };
const two = [{ id: bpc.id, quantity: 2 }];
const settings = extra => sql.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run('store', JSON.stringify({ shippingCents: 500, freeShippingAt: 1000000, packDiscounts: { '1': 0, '3': 10, '5': 15, '10': 20 }, rewardsEnabled: true, ...extra }));
const grant = (owner, points, extra = {}) => sql.prepare('INSERT INTO rewards(id,owner,points,reason,created,kind,order_id,available_at) VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(), owner, points, extra.reason || 'Fixture grant', extra.created ?? clock, extra.kind || 'adjust', extra.orderId ?? null, extra.availableAt ?? null);
const profile = owner => sql.prepare('INSERT OR IGNORE INTO profiles(id,name,created) VALUES(?,?,?)').run(owner, 'Isolated fixture', clock);
const ledger = owner => sql.prepare('SELECT points,kind,order_id AS orderId,available_at AS availableAt FROM rewards WHERE owner=? ORDER BY created,rowid').all(owner).map(row => ({ ...row }));
const balance = owner => rewards.rewardBalance(db, owner, clock);
const orderCount = () => Number(sql.prepare('SELECT COUNT(*) AS n FROM orders').get().n);
const body = (q, extra = {}) => ({ accepted: true, requestKey: randomUUID(), address, expectedTotal: q.total, quoteId: q.quoteId, shippingOptionId: q.shippingOptionId, useRewards: true, ...extra });
function reconciles(q) {
  const items = q.items.reduce((sum, item) => sum + item.lineTotal, 0);
  assert.equal(items + q.shipping + q.tax, q.total, 'Products, shipping and tax add up to the charged total');
  assert.equal(q.subtotal - q.discount, items, 'Every discount cent, points included, is allocated to a line');
  for (const item of q.items) assert(Number.isSafeInteger(item.lineTotal) && item.lineTotal >= 0);
}

function rules() {
  const d = rewards.defaultRewardsRules;
  assert.deepEqual(rewards.rewardsRules(undefined), d);
  assert.deepEqual(rewards.rewardsRules({ pointsPerDollar: 0, pendingDays: 7, maxPercentOfItems: '50', extra: 1 }), { ...d, pendingDays: 7 }, 'Invalid saved fields fall back field by field');
  assert.equal(rewards.pointsEarned(9999, d), 99, 'Earning rounds down to whole points');
  assert.equal(rewards.pointsEarned(-5, d), 0);
  assert.equal(rewards.pointsValueCents(119, d), 500, 'Value counts whole dollars only');
  assert.equal(rewards.redeemablePoints(1000, 10000, d), 600, 'Credit stops at 30% of products');
  assert.equal(rewards.redeemablePoints(130, 100000, d), 120, 'Whole-dollar steps within the balance');
  assert.equal(rewards.redeemablePoints(99, 100000, d), 0, 'Below the minimum nothing is used');
  assert.equal(rewards.redeemablePoints(1000, 1500, d), 0, 'A small order whose cap is under the minimum uses nothing');
  assert.equal(rewards.redeemablePoints(-40, 100000, d), 0);
  const credited = rewards.applyRewardCredit([{ lineTotal: 3333 }, { lineTotal: 3333 }, { lineTotal: 3334 }], 1000);
  assert.equal(credited.reduce((s, i) => s + i.lineTotal, 0), 9000);
  assert.equal(credited.reduce((s, i) => s + i.lineRewardDiscount, 0), 1000);
  assert.throws(() => rewards.applyRewardCredit([{ lineTotal: 100 }], 101));
}

async function checkoutFlow() {
  const owner = 'reward-owner-a';
  profile(owner);
  // Off: nothing can be used, and a stale browser flag is refused before any order exists.
  settings({ rewardsEnabled: false });
  grant(owner, 500);
  grant(owner, 300, { kind: 'earn', availableAt: clock + 5 * DAY, reason: 'Pending fixture' });
  await assert.rejects(issueQuote(owner, two, address, undefined, undefined, false, true), /cannot be used right now/);
  settings();
  assert.deepEqual(await balance(owner), { available: 500, pending: 300, nextAvailableAt: clock + 5 * DAY }, 'Pending points are not usable yet');

  const plain = await issueQuote(owner, two, address, undefined, undefined, false, false);
  assert.equal(plain.rewards, undefined, 'Points are used only when asked');
  const q = await issueQuote(owner, two, address, undefined, undefined, false, true);
  reconciles(q);
  assert.deepEqual(q.rewards, { points: 500, savings: 2500 }, 'The server sizes the credit from the usable balance');
  assert.equal(q.rewardsEarn, Math.floor((q.total - q.shipping - q.tax) / 100), 'Checkout shows the points this order will earn');
  assert.equal(q.shipping, plain.shipping, 'Shipping is unchanged by points');
  assert(q.tax < plain.tax, 'Tax is charged on the total after points');
  assert.equal(q.total, plain.total - 2500 - (plain.tax - q.tax));

  // Re-selecting a delivery option keeps the same credit.
  const reselected = await issueQuote(owner, two, address, undefined, { quoteId: q.quoteId, shippingOptionId: q.shippingOptionId }, false, true);
  assert.deepEqual(reselected.rewards, q.rewards);

  const placed = await checkout(owner, two, body(q));
  assert.equal(paymentRequests.at(-1).totalCents, q.total, 'The payment amount includes the points credit');
  assert.deepEqual(ledger(owner).filter(e => e.kind === 'redeem'), [{ points: -500, kind: 'redeem', orderId: placed.id, availableAt: clock }]);
  assert.equal((await balance(owner)).available, 0, 'Spent points leave the usable balance at once');
  const saved = JSON.parse(sql.prepare('SELECT data FROM orders WHERE id=?').get(placed.id).data);
  assert.deepEqual(saved.rewards, { points: 500, savings: 2500 });
  assert.equal(saved.rewardsEarn, undefined, 'The earn estimate is not stored on the order');
  assert.deepEqual(orderView(saved).rewards, { points: 500, savings: 2500 }, 'Customers see the points used on their order');
  assert.match(anetOrderDetails(saved).note, /500 rewards points saved \$25\.00/);
  assert.match(orderEmailHtml(placed.id, saved), /Includes 500 rewards points/);
  assert.doesNotThrow(() => recoveryAmounts(saved), 'Checkout recovery accepts an order that used points');

  // A retried request returns the same order and never spends twice.
  const replay = await checkout(owner, two, body(q));
  assert.equal(replay.id, placed.id);
  assert.equal(ledger(owner).filter(e => e.kind === 'redeem').length, 1);

  // Confirmed payment earns points on the products actually paid, held for the pending period.
  verification = { state: 'paid' };
  assert.equal((await reconcile(owner, placed.id)).status, 'paid');
  const earned = ledger(owner).filter(e => e.kind === 'earn' && e.orderId === placed.id);
  assert.deepEqual(earned, [{ points: Math.floor((q.total - q.shipping - q.tax) / 100), kind: 'earn', orderId: placed.id, availableAt: clock + 14 * DAY }]);
  assert.equal((await reconcile(owner, placed.id)).status, 'paid');
  const repeat = rewards.earnStatement(db, { orderId: placed.id, owner, total: q.total, saved, rules: rewards.defaultRewardsRules, enabled: true, now: clock });
  await db.batch([repeat]);
  assert.equal(ledger(owner).filter(e => e.kind === 'earn' && e.orderId === placed.id).length, 1, 'Repeated confirmations earn once');
  clock += 15 * DAY;
  assert.equal((await balance(owner)).available, 300 + earned[0].points, 'Earned points become usable after the pending period');
  verification = { state: 'pending', providerReference: null, noPaymentFound: true };
  return placed.id;
}

async function spendingIsGuarded() {
  const owner = 'reward-owner-b';
  profile(owner);
  checkoutEmail = 'reward-b@example.invalid';
  grant(owner, 500);
  const q = await issueQuote(owner, two, address, undefined, undefined, false, true);
  grant(owner, -200, { reason: 'Spent elsewhere' });
  const before = orderCount();
  await assert.rejects(checkout(owner, two, body(q)), /quote changed or expired/);
  assert.equal(orderCount(), before, 'A changed balance cannot charge an old points quote');
  assert.equal(ledger(owner).filter(e => e.kind === 'redeem').length, 0);
  // The guard itself: overspending rolls back the whole batch.
  const orderId = randomUUID();
  await assert.rejects(db.batch(rewards.redeemStatements(db, { orderId, owner, points: 400, now: clock, guard: randomUUID() })));
  assert.equal(ledger(owner).filter(e => e.kind === 'redeem').length, 0, 'No partial redemption is left behind');
  assert.equal(Number(sql.prepare('SELECT COUNT(*) AS n FROM transaction_guards').get().n), 0);
  await db.batch(rewards.redeemStatements(db, { orderId, owner, points: 300, now: clock, guard: randomUUID() }));
  assert.equal((await balance(owner)).available, 0);
}

async function earningRules() {
  const owner = 'reward-owner-c';
  profile(owner);
  const make = (data, status = 'paid') => { const id = randomUUID(); sql.prepare('INSERT INTO orders(id,owner,request_key,status,data,total,created,updated) VALUES(?,?,?,?,?,?,?,?)').run(id, owner, randomUUID(), status, JSON.stringify(data), 10900, clock, clock); return id; };
  const data = { items: [{ id: bpc.id, quantity: 1, lineTotal: 10000 }] };
  const testOrder = make({ ...data, internalTest: true });
  assert.equal(rewards.earnStatement(db, { orderId: testOrder, owner, total: 10900, saved: { ...data, internalTest: true }, rules: rewards.defaultRewardsRules, enabled: true, now: clock }), null, 'Internal test orders earn nothing');
  assert.equal(rewards.earnStatement(db, { orderId: testOrder, owner, total: 10900, saved: data, rules: rewards.defaultRewardsRules, enabled: false, now: clock }), null, 'Nothing is earned while the program is off');
  const unpaid = make(data, 'awaiting_payment');
  await db.batch([rewards.earnStatement(db, { orderId: unpaid, owner, total: 10900, saved: data, rules: rewards.defaultRewardsRules, enabled: true, now: clock })]);
  assert.equal(ledger(owner).length, 0, 'An unpaid order earns nothing');
  const wrongTotal = make(data);
  await db.batch([rewards.earnStatement(db, { orderId: wrongTotal, owner, total: 1, saved: data, rules: rewards.defaultRewardsRules, enabled: true, now: clock })]);
  assert.equal(ledger(owner).length, 0, 'Earning requires the paid total that was saved');
  const custom = { ...rewards.defaultRewardsRules, pointsPerDollar: 3, pendingDays: 0 };
  await db.batch([rewards.earnStatement(db, { orderId: wrongTotal, owner, total: 10900, saved: data, rules: custom, enabled: true, now: clock })]);
  assert.deepEqual(ledger(owner), [{ points: 300, kind: 'earn', orderId: wrongTotal, availableAt: clock }]);
}

async function heldPoints(paidOrder) {
  const owner = 'reward-owner-d';
  profile(owner);
  checkoutEmail = 'reward-d@example.invalid';
  grant(owner, 400);
  const q = await issueQuote(owner, two, address, undefined, undefined, false, true);
  const placed = await checkout(owner, two, body(q));
  assert.equal((await balance(owner)).available, 0);
  const summary = await rewards.rewardsAdminSummary(db, clock, rewards.defaultRewardsRules);
  const held = summary.held.find(h => h.orderId === placed.id);
  assert.equal(held.points, 400); assert.equal(held.email, 'reward-d@example.invalid');
  assert(!summary.held.some(h => h.orderId === paidOrder), 'Paid orders are not listed as holding points');
  // A return never happens while the order is still an open checkout.
  await db.batch([rewards.returnStatement(db, placed.id, clock)]);
  assert.equal((await balance(owner)).available, 0, 'An open checkout keeps its points held');
  await db.batch([rewards.returnStatement(db, paidOrder, clock)]);
  assert.equal(ledger('reward-owner-a').filter(e => e.kind === 'return').length, 0, 'A paid order never gets its points back');
  // The store cancels the unpaid checkout once the provider confirms no payment: points return in that same batch.
  const row = sql.prepare('SELECT id,status,data,total,checkout_ref,created,payment_ref,notification_id FROM orders WHERE id=?').get(placed.id);
  const verify = async () => ({ state: 'pending', noPaymentFound: true });
  assert.equal(await releaseUnpaidOrder(db, verify, { ...row }, clock), true);
  assert.equal(sql.prepare('SELECT status FROM orders WHERE id=?').get(placed.id).status, 'cancelled');
  assert.deepEqual(ledger(owner).filter(e => e.kind === 'return'), [{ points: 400, kind: 'return', orderId: placed.id, availableAt: clock }]);
  assert.equal((await balance(owner)).available, 400, 'Returned points are usable again');
  await db.batch([rewards.returnStatement(db, placed.id, clock)]);
  assert.equal(ledger(owner).filter(e => e.kind === 'return').length, 1, 'Points return once');
  assert(!(await rewards.rewardsAdminSummary(db, clock, rewards.defaultRewardsRules)).held.some(h => h.orderId === placed.id));
}

async function guestOrdersJoin() {
  const guest = 'guest:' + randomUUID(), owner = 'reward-owner-e';
  profile(owner);
  const data = { guest: true, email: 'reward-e@example.invalid', items: [{ id: bpc.id, quantity: 1, lineTotal: 10000 }] };
  assert.equal(rewards.earnStatement(db, { orderId: randomUUID(), owner: guest, total: 10900, saved: data, rules: rewards.defaultRewardsRules, enabled: true, now: clock }), null, 'A guest checkout earns nothing until it joins an account');
  // Past purchases count: account orders and joined guest orders, from before the program too.
  const since = clock - DAY;
  const make = (paidAt, extra = {}, status = 'delivered') => { const id = randomUUID(); sql.prepare('INSERT INTO orders(id,owner,request_key,status,data,total,created,updated) VALUES(?,?,?,?,?,?,?,?)').run(id, owner, randomUUID(), status, JSON.stringify({ ...data, ...(paidAt ? { paidAt } : {}), ...extra }), 10900, clock - 40 * DAY, clock); return id; };
  const before = make(since - 30 * DAY), during = make(since + 5), test = make(since + 6, { internalTest: true });
  const own = make(since - 10 * DAY, { guest: undefined }), undated = make(null), cancelled = make(since - 5, {}, 'cancelled'), wholesale = make(since - 5, { email: 'Bulk@Example.invalid ' });
  assert.deepEqual(await rewards.saveNoPointsEmails(db, 'bulk@example.invalid, not-an-email\nBULK@example.invalid'), ['bulk@example.invalid'], 'The wholesale list keeps real emails once, lower case');
  assert.deepEqual(await rewards.noPointsEmails(db), ['bulk@example.invalid']);
  const cfg = { rewardsEnabled: true, rewardsSince: since, rewards: rewards.defaultRewardsRules };
  assert.equal(await rewards.earnPastOrders(db, owner, { ...cfg, rewardsEnabled: false }, clock), 0, 'Nothing while the program is off');
  assert.equal(await rewards.earnPastOrders(db, guest, cfg, clock), 0, 'Nothing for a guest');
  assert.equal(await rewards.earnPastOrders(db, owner, cfg, clock), 400);
  const got = Object.fromEntries(ledger(owner).map(e => [e.orderId, e.availableAt]));
  assert.deepEqual(got, { [before]: since - 30 * DAY + 14 * DAY, [during]: since + 5 + 14 * DAY, [own]: since - 10 * DAY + 14 * DAY, [undated]: clock - 40 * DAY + 14 * DAY }, 'Every paid order earns once, held from its payment day; never a test, cancelled or wholesale order');
  assert.equal((await rewards.rewardBalance(db, owner, clock)).available, 200, 'Orders older than the holding period are usable at once');
  assert.equal(await rewards.earnPastOrders(db, owner, cfg, clock), 0, 'Signing in again earns nothing more');
  // A wholesale buyer earns nothing on a new payment either, and a damaged list never blocks a payment.
  const paidNow = (email) => { const id = randomUUID(); sql.prepare('INSERT INTO orders(id,owner,request_key,status,data,total,created,updated) VALUES(?,?,?,?,?,?,?,?)').run(id, owner, randomUUID(), 'paid', JSON.stringify({ ...data, email }), 10900, clock, clock); return id; };
  const earnNow = async (id, email) => { await db.batch([rewards.earnStatement(db, { orderId: id, owner, total: 10900, saved: { ...data, email }, rules: rewards.defaultRewardsRules, enabled: true, now: clock })]); return ledger(owner).some(e => e.orderId === id); };
  assert.equal(await earnNow(paidNow('bulk@example.invalid'), 'bulk@example.invalid'), false, 'A wholesale buyer\'s new order earns nothing');
  sql.prepare("UPDATE settings SET value='not json' WHERE key='rewards_no_points'").run();
  assert.deepEqual(await rewards.noPointsEmails(db), []);
  assert.equal(await earnNow(paidNow('reward-e@example.invalid'), 'reward-e@example.invalid'), true, 'A damaged list reads as empty and the payment still earns');
  sql.prepare("DELETE FROM settings WHERE key='rewards_no_points'").run();
  void test; void cancelled; void wholesale;
}

async function adminRules() {
  const inheritedLoad = Module._load;
  let staff = { email: 'owner@example.invalid', role: 'owner' };
  Module._load = function(request, parent, isMain) {
    if (parent?.filename.endsWith('/app/api/admin/rewards/route.ts')) {
      if (request === 'next/server') return { NextResponse: { json: (value, options) => new Response(JSON.stringify(value), { ...options, headers: { 'Content-Type': 'application/json', ...options.headers } }) } };
      if (request === '@/lib/runtime') return runtime;
      if (request === '@/lib/auth') return { requireStaff: async permission => { if (!staff || !can(staff.role, permission)) throw new Error('Administrator access required.'); return staff; } };
    }
    return inheritedLoad.call(this, request.startsWith('@/') ? path.join(root, request.slice(2)) : request, parent, isMain);
  };
  try {
    settings();
    const { POST } = require('../app/api/admin/rewards/route.ts');
    async function call(payload, origin = 'https://example.invalid') {
      const url = 'https://example.invalid/api/admin/rewards';
      const req = new Request(url, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(payload) });
      req.nextUrl = new URL(url);
      const response = await POST(req);
      return { status: response.status, data: await response.json() };
    }
    const program = await call({ op: 'program' });
    assert.equal(program.status, 200, JSON.stringify(program.data));
    assert.equal(program.data.enabled, true); assert.deepEqual(program.data.rules, rewards.defaultRewardsRules);
    assert(Number.isSafeInteger(program.data.summary.available) && Array.isArray(program.data.summary.held));
    const next = { pointsPerDollar: 2, pointsPerDollarOff: 20, minimumRedeem: 200, maxPercentOfItems: 25, pendingDays: 7 };
    const saved = await call({ op: 'rules', rules: next });
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    const stored = JSON.parse(sql.prepare("SELECT value FROM settings WHERE key='store'").get().value);
    assert.deepEqual(stored.rewards, next); assert.equal(stored.rewardsEnabled, true); assert.equal(stored.shippingCents, 500, 'Other store settings are preserved');
    const event = sql.prepare("SELECT summary,actor FROM change_events WHERE entity_type='setting' ORDER BY recorded_at DESC,rowid DESC LIMIT 1").get();
    assert.match(event.summary, /Rewards rules updated: points per \$1 1 to 2, minimum points 100 to 200, maximum % of products 30 to 25, pending days 14 to 7/);
    assert.equal(event.actor, 'owner@example.invalid');
    assert.equal((await call({ op: 'rules', rules: next })).data.message, 'Rewards rules unchanged.');
    assert.equal((await call({ op: 'rules', rules: { ...next, pointsPerDollar: 0 } })).status, 400);
    assert.equal((await call({ op: 'rules', rules: { ...next, rewardsEnabled: false } })).status, 400, 'The rules form cannot switch the program');
    assert.equal((await call({ op: 'program' }, 'https://elsewhere.invalid')).status, 403, 'Another site cannot call this');
    staff = { email: 'fulfillment@example.invalid', role: 'fulfillment' };
    assert.equal((await call({ op: 'program' })).status, 403, 'Fulfillment staff cannot read the program');
    assert.equal((await call({ op: 'rules', rules: next })).status, 403);
  } finally { Module._load = inheritedLoad; }
}

(async () => {
  sql.prepare('INSERT INTO product_overrides(id,data) VALUES(?,?)').run(bpc.id, JSON.stringify({ price: 10000, inStock: true, purchasable: true, stockQuantity: 100, maxQuantity: 100, sale: null, packPrices: {} }));
  rules();
  const paidOrder = await checkoutFlow();
  await spendingIsGuarded();
  await earningRules();
  await heldPoints(paidOrder);
  await guestOrdersJoin();
  await adminRules();
  console.log('PASS: rewards program v2: rules, checkout redemption, earning on payment, automatic returns from cancelled checkouts, past purchases and joined guest orders earning at sign-in, wholesale buyers earning nothing, and the admin rules API. Isolated SQLite; payment, auth and mail mocked.');
})().catch(error => { console.error(error); process.exit(1); });
