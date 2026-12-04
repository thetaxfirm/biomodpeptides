/* Actual admin-reply-rule POST handler: who may change the name customers see on desk replies, what a
 * name may be, and exactly what is stored. In-memory SQLite and isolated identities only.
 * No live database, email, customer records or network. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { DatabaseSync } = require('node:sqlite');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const filename = path.join(root, 'app/api/store/[action]/route.ts');
if (!require.extensions['.ts']) require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText, f);
const mail = require('../lib/customer-mail.ts');
const staff = require('./staff-module-fixture.cjs').loadStaffModule();
const sql = new DatabaseSync(':memory:');
sql.exec('CREATE TABLE settings(key TEXT PRIMARY KEY NOT NULL,value TEXT NOT NULL)');
const upsert = 'INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value';
const db = Object.freeze({ fixture: 'isolated-db' }), env = Object.freeze({ fixture: 'isolated', DB: db });
let role, calls, authorized, forbiddenCalls = 0;
const oldFetch = global.fetch;
global.fetch = () => { forbiddenCalls++; throw Error('External network is forbidden'); };
const forbidden = name => () => { forbiddenCalls++; throw Error('Forbidden dependency: ' + name); };
const note = (name, value) => calls.push({ name, value });
const called = name => calls.filter(call => call.name === name);
const checkedStaff = () => assert(authorized, 'Staff authorization must precede every read and write');
const savedName = () => { const row = sql.prepare('SELECT value FROM settings WHERE key=?').get(mail.CUSTOMER_CARE_SETTING); return row ? JSON.parse(row.value) : null; };
const dependencies = {
  '@/lib/auth': {
    session: async () => { note('session'); return { id: 'isolated-session' }; },
    rateLimit: async () => note('rateLimit'),
    staffRole: async () => null,
    requireAdmin: forbidden('owner-only gate on a staff action'),
    // The real role rules decide: a role without the action's permission never reaches the handler.
    requireStaff: async permission => {
      note('requireStaff', permission);
      if (!staff.isStaffRole(role) && role !== 'owner') throw Error('Administrator access required.');
      if (role !== 'owner' && !staff.can(role, permission)) throw Error('Administrator access required.');
      authorized = true;
      return { id: role, email: role + '@example.invalid', role };
    },
  },
  '@/lib/runtime': { runtime: () => env, database: () => db, parse: (value, fallback) => { try { return value ? JSON.parse(value) : fallback; } catch { return fallback; } }, all: forbidden('unrelated read'), one: forbidden('unrelated read'), run: forbidden('unaudited write') },
  '@/lib/change-history': {
    withAuditDb: database => database,
    // Every name change is an audited write under the person who made it.
    auditRun: async (database, actor, query, ...values) => {
      checkedStaff(); assert.equal(database, db);
      assert.deepEqual(actor, { source: 'admin', actor: role + '@example.invalid', actorType: 'staff', action: 'admin-reply-rule' });
      assert.equal(query, upsert, 'Only the one name setting may be written');
      note('write', values);
      const result = sql.prepare(query).run(...values);
      return { meta: { changes: Number(result.changes) } };
    },
  },
  '@/lib/staff': staff,
  '@/lib/customer-mail': mail,
  '@/lib/request-replies': {
    replyDeskOptions: async received => { checkedStaff(); assert.equal(received, env); return { coas: [], codes: [], rules: [], learning: { recent: 0, unchanged: 0 }, bridgeSeen: null, storeSends: true, careName: mail.customerCareFor(savedName()?.name).name }; },
    saveReplyRule: async (received, input, actor) => { checkedStaff(); assert.equal(received, env); assert.equal(actor.email, role + '@example.invalid'); note('save-rule', input); },
  },
  '@/lib/request-forward': { teamMembers: async () => { checkedStaff(); return []; } },
  '@/lib/public-catalog': { publicCatalog: async () => ({ verified: false, products: [] }) },
};
class FixtureResponse extends Response {
  static json(value, options = {}) { return new FixtureResponse(JSON.stringify(value), { ...options, headers: { 'Content-Type': 'application/json', ...options.headers } }); }
}
const mod = new Module(filename, module);
mod.filename = filename; mod.paths = Module._nodeModulePaths(path.dirname(filename));
const localRequire = Module.createRequire(filename);
mod.require = name => {
  if (name === 'next/server') return { NextResponse: FixtureResponse, after: forbidden('background callback') };
  if (Object.hasOwn(dependencies, name)) return dependencies[name];
  if (name === 'next/headers' || name.startsWith('@/')) return new Proxy({}, { get: (_, key) => key === '__esModule' ? true : forbidden(name + ':' + String(key)) });
  return localRequire(name);
};
require('./store-api-fixture.cjs').link(mod);
mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText, filename);
const { POST } = mod.exports;
function reset(as = 'owner', keep = false) { role = as; calls = []; authorized = false; if (!keep) sql.exec('DELETE FROM settings'); }
async function request(body, headers = {}) {
  const req = new Request('https://store.example.invalid/api/store/admin-reply-rule', { method: 'POST', headers: { origin: 'https://store.example.invalid', 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  req.nextUrl = new URL(req.url);
  const response = await POST(req, { params: Promise.resolve({ action: 'admin-reply-rule' }) });
  return { status: response.status, body: await response.json() };
}
(async () => {
  // An owner or a manager puts a name on replies. Exactly one setting row is written, under that person.
  for (const who of ['owner', 'manager']) {
    reset(who);
    const result = await request({ careName: 'Bryan' });
    assert.equal(result.status, 200, who);
    assert.equal(result.body.message, 'Replies now go out as Bryan.'); assert.equal(result.body.careName, 'Bryan'); assert.equal(result.body.storeSends, true);
    assert.deepEqual(called('requireStaff').map(call => call.value), ['requests:write']);
    assert.deepEqual(called('write').map(call => call.value), [[mail.CUSTOMER_CARE_SETTING, '{"name":"Bryan"}']]);
    assert.deepEqual(savedName(), { name: 'Bryan' }); assert.equal(called('save-rule').length, 0, 'A name change is not a drafting rule');
  }
  // A later change replaces the name: one row, tidied spacing, nothing else stored.
  reset('manager'); await request({ careName: 'Bryan' }); reset('manager', true);
  let result = await request({ careName: '  Dana   O\'Neil-Reyes  ' });
  assert.equal(result.status, 200); assert.equal(result.body.careName, "Dana O'Neil-Reyes");
  assert.deepEqual(sql.prepare('SELECT key,value FROM settings').all().map(row => ({ ...row })), [{ key: mail.CUSTOMER_CARE_SETTING, value: JSON.stringify({ name: "Dana O'Neil-Reyes" }) }]);
  // Support staff answer customers but do not choose the name on the mail.
  reset('manager'); await request({ careName: 'Bryan' }); reset('support', true);
  result = await request({ careName: 'Someone Else' });
  assert.equal(result.status, 403); assert.equal(result.body.error, 'Only an owner or manager can change the name on replies.');
  assert.equal(called('write').length, 0); assert.deepEqual(savedName(), { name: 'Bryan' });
  // Roles without the desk permission, customers and signed-out visitors never reach the handler.
  for (const who of ['fulfillment', 'catalog', 'customer', 'signedout']) {
    reset('manager'); await request({ careName: 'Bryan' }); reset(who, true);
    result = await request({ careName: 'Someone Else' });
    assert.notEqual(result.status, 200, who); assert.equal(called('write').length, 0, who); assert.deepEqual(savedName(), { name: 'Bryan' }, who);
  }
  // A name is letters with spaces, periods, apostrophes or hyphens. Anything that could alter a mail
  // header or the markup is refused, and the saved name stays.
  for (const bad of ['', ' ', 'B', 'A'.repeat(41), 'Bryan <intruder@example.invalid>', 'Bryan\nBcc: intruder@example.invalid', 'Bryan\r\nSubject: x', 'Bryan, Team', '"Bryan"', 'Bryan | Owner', '1234', '.Bryan', 'Bryan@Store', 'Bryan;Team', '<b>Bryan</b>']) {
    reset('manager'); await request({ careName: 'Bryan' }); reset('owner', true);
    result = await request({ careName: bad });
    assert.equal(result.status, 400, JSON.stringify(bad)); assert.equal(result.body.error, 'Use a short name: letters, spaces, periods, apostrophes or hyphens.');
    assert.equal(called('write').length, 0, JSON.stringify(bad)); assert.deepEqual(savedName(), { name: 'Bryan' });
  }
  // Oversized or mistyped input stops at validation.
  for (const bad of ['A'.repeat(81), 7, null, { name: 'Bryan' }]) {
    reset('owner'); result = await request({ careName: bad });
    assert.notEqual(result.status, 200, JSON.stringify(bad)); assert.equal(called('write').length, 0); assert.equal(savedName(), null);
  }
  // Another origin is refused before any staff work.
  reset('owner'); result = await request({ careName: 'Bryan' }, { origin: 'https://other.example.invalid' });
  assert.equal(result.status, 403); assert.equal(calls.length, 0); assert.equal(savedName(), null);
  // An ordinary drafting rule still saves the way it did, for support staff too, and writes no setting.
  for (const who of ['owner', 'manager', 'support']) {
    reset(who); result = await request({ rule: 'Keep replies short.' });
    assert.equal(result.status, 200, who); assert.equal(result.body.message, 'Rule saved. The next drafts will follow it.');
    assert.deepEqual(called('save-rule').map(call => call.value), [{ rule: 'Keep replies short.' }]); assert.equal(called('write').length, 0); assert.equal(savedName(), null);
  }
  assert.equal(forbiddenCalls, 0);
  console.log('PASS: actual admin-reply-rule route; owner and manager change the name on desk replies through one audited setting write; support, other roles, customers and other origins cannot; unsafe names refused with the saved name kept; ordinary rules unchanged. No network or real records.');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => { global.fetch = oldFetch; sql.close(); });
