import { z } from 'zod';
import { pointsEarned, pointsValueCents, rewardsRuleLimits, type RewardsRules } from './rewards-rules';
export * from './rewards-rules';
// Store rewards: an append-only points ledger. Points are earned on confirmed payment,
// become usable after a holding period, and are spent as a whole-dollar credit at checkout.
const DAY = 86400000;
const rule = (key: keyof RewardsRules) => z.number().int().min(rewardsRuleLimits[key][0]).max(rewardsRuleLimits[key][1]);
export const rewardsRulesSchema = z.object({ pointsPerDollar: rule('pointsPerDollar'), pointsPerDollarOff: rule('pointsPerDollarOff'), minimumRedeem: rule('minimumRedeem'), maxPercentOfItems: rule('maxPercentOfItems'), pendingDays: rule('pendingDays') }).strict();
// Usable now: every entry whose availability time has passed. Spending and adjustments count at once.
const usable = 'COALESCE(available_at,created)<=?';
export async function rewardBalance(db: D1Database, owner: string, now: number) {
    const row = await db.prepare(`SELECT COALESCE(SUM(CASE WHEN ${usable} THEN points ELSE 0 END),0) AS available, COALESCE(SUM(CASE WHEN ${usable} THEN 0 ELSE points END),0) AS pending, MIN(CASE WHEN ${usable} THEN NULL ELSE available_at END) AS nextAvailableAt FROM rewards WHERE owner=?`).bind(now, now, now, owner).first<{ available: number; pending: number; nextAvailableAt: number | null }>();
    return { available: Number(row?.available || 0), pending: Number(row?.pending || 0), nextAvailableAt: row?.nextAvailableAt ?? null };
}
/** Balance plus its checkout value, for customer screens. */
export async function rewardSummary(db: D1Database, owner: string, now: number, rules: RewardsRules) {
    const balance = await rewardBalance(db, owner, now);
    return { ...balance, valueCents: pointsValueCents(balance.available, rules) };
}
export async function rewardHistory(db: D1Database, owner: string, limit = 100) {
    return (await db.prepare('SELECT points,reason,kind,order_id AS orderId,created,available_at AS availableAt FROM rewards WHERE owner=? ORDER BY created DESC,id DESC LIMIT ?').bind(owner, limit).all<{ points: number; reason: string; kind: string; orderId: string | null; created: number; availableAt: number | null }>()).results;
}
const shortId = (id: string) => id.slice(0, 8);
// Wholesale buyers (owner, Dec 17 2026: past buyers earn on past sales, "not people who buy wholesale").
// The store has no wholesale marker, so staff keep a list of their emails in Admin > Rewards. An order
// placed with a listed email earns no points, past or new. A damaged list reads as empty.
export const NO_POINTS_KEY = 'rewards_no_points';
const notListed = (orders: string) => `NOT EXISTS(SELECT 1 FROM settings np, json_each(CASE WHEN json_valid(np.value) THEN np.value ELSE '[]' END) e WHERE np.key='${NO_POINTS_KEY}' AND e.value=lower(trim(json_extract(${orders}.data,'$.email'))))`;
const cleanEmails = (input: unknown) => [...new Set((Array.isArray(input) ? input : String(input ?? '').split(/[\s,;]+/)).map(v => String(v).trim().toLowerCase()).filter(v => /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/.test(v) && v.length <= 254))].slice(0, 500).sort();
export async function noPointsEmails(db: D1Database): Promise<string[]> {
    try { const row = await db.prepare('SELECT value FROM settings WHERE key=?').bind(NO_POINTS_KEY).first<{ value: string }>(); return cleanEmails(JSON.parse(row?.value || '[]')); } catch { return []; }
}
export async function saveNoPointsEmails(db: D1Database, input: unknown) {
    const list = cleanEmails(input);
    await db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(NO_POINTS_KEY, JSON.stringify(list)).run();
    return list;
}
/** Spend points in the same transaction that creates the order. The guard rolls back the whole
 * batch if the usable balance would go below zero, so two checkouts cannot spend the same points. */
export function redeemStatements(db: D1Database, input: { orderId: string; owner: string; points: number; now: number; guard: string }) {
    if (!Number.isSafeInteger(input.points) || input.points <= 0) throw new Error('Invalid points redemption.');
    return [
        db.prepare("INSERT INTO rewards(id,owner,points,reason,created,kind,order_id,available_at) VALUES(?,?,?,?,?,'redeem',?,?)").bind(crypto.randomUUID(), input.owner, -input.points, 'Used on order ' + shortId(input.orderId), input.now, input.orderId, input.now),
        db.prepare(`INSERT INTO transaction_guards(id,valid) SELECT ?,CASE WHEN (SELECT COALESCE(SUM(points),0) FROM rewards WHERE owner=? AND ${usable})>=0 THEN 1 ELSE 0 END`).bind(input.guard, input.owner, input.now),
        db.prepare('DELETE FROM transaction_guards WHERE id=?').bind(input.guard),
    ];
}
/** Points for a confirmed payment, written in the payment batch. Runs only if the order is paid at
 * the saved total; the unique order index makes repeated confirmations a no-op. */
export function earnStatement(db: D1Database, input: { orderId: string; owner: string; total: number; saved: Record<string, any>; rules: RewardsRules; enabled: boolean; now: number }) {
    if (!input.enabled || input.saved.internalTest === true || !Array.isArray(input.saved.items) || input.owner.startsWith('guest:')) return null;
    const itemsCents = input.saved.items.reduce((sum: number, item: any) => sum + (Number.isSafeInteger(item?.lineTotal) && item.lineTotal > 0 ? item.lineTotal : 0), 0);
    const points = pointsEarned(itemsCents, input.rules);
    if (points <= 0) return null;
    return db.prepare("INSERT OR IGNORE INTO rewards(id,owner,points,reason,created,kind,order_id,available_at) SELECT ?,?,?,?,?,'earn',?,? WHERE EXISTS(SELECT 1 FROM orders WHERE id=? AND owner=? AND status='paid' AND total=? AND " + notListed('orders') + ')')
        .bind(crypto.randomUUID(), input.owner, points, 'Earned on order ' + shortId(input.orderId), input.now, input.orderId, input.now + input.rules.pendingDays * DAY, input.orderId, input.owner, input.total);
}
/** Points a cancelled unpaid order was holding go back to the customer, in the batch that cancels it.
 * Does nothing unless that order is now cancelled and spent points; one return per order. */
export function returnStatement(db: D1Database, orderId: string, now: number) {
    return db.prepare("INSERT OR IGNORE INTO rewards(id,owner,points,reason,created,kind,order_id,available_at) SELECT ?,r.owner,-r.points,?,?,'return',r.order_id,? FROM rewards r JOIN orders o ON o.id=r.order_id WHERE r.order_id=? AND r.kind='redeem' AND o.status='cancelled'")
        .bind(crypto.randomUUID(), 'Returned from cancelled order ' + shortId(orderId), now, now, orderId);
}
/** Past purchases count (owner, Dec 17 2026: "just the 5% for past sales"). Every paid order in this
 * account that has not earned yet earns now: orders from before the program started, and guest orders
 * that have just joined the account. Runs at sign-in and when the account opens, only while the program
 * is on. The holding period runs from the payment day, so older orders are usable at once. Test orders
 * and wholesale buyers earn nothing; one earn per order, ever. */
export async function earnPastOrders(db: D1Database, owner: string, cfg: { rewardsEnabled: boolean; rewards: RewardsRules }, now: number) {
    if (!cfg.rewardsEnabled || owner.startsWith('guest:')) return 0;
    const orders = (await db.prepare(`SELECT o.id,o.data,o.created FROM orders o WHERE o.owner=? AND o.status IN ('paid','labeling','shipped','delivered') AND NOT EXISTS(SELECT 1 FROM rewards r WHERE r.order_id=o.id AND r.kind='earn') AND ${notListed('o')} ORDER BY o.created LIMIT 50`).bind(owner).all<{ id: string; data: string; created: number }>()).results;
    let earned = 0;
    for (const order of orders) {
        let saved: Record<string, any>; try { saved = JSON.parse(order.data); } catch { continue; }
        if (saved.internalTest === true || !Array.isArray(saved.items)) continue;
        const paidAt = Number.isSafeInteger(saved.paidAt) ? saved.paidAt : order.created;
        const itemsCents = saved.items.reduce((sum: number, item: any) => sum + (Number.isSafeInteger(item?.lineTotal) && item.lineTotal > 0 ? item.lineTotal : 0), 0);
        const points = pointsEarned(itemsCents, cfg.rewards);
        if (points <= 0) continue;
        const result = await db.prepare("INSERT OR IGNORE INTO rewards(id,owner,points,reason,created,kind,order_id,available_at) VALUES(?,?,?,?,?,'earn',?,?)").bind(crypto.randomUUID(), owner, points, 'Earned on order ' + shortId(order.id), now, order.id, paidAt + cfg.rewards.pendingDays * DAY).run();
        if (result.meta.changes) earned += points;
    }
    return earned;
}
/** Staff overview: what customers can spend, what is pending, and points held by unpaid orders. */
export async function rewardsAdminSummary(db: D1Database, now: number, rules: RewardsRules) {
    const totals = await db.prepare(`SELECT COALESCE(SUM(CASE WHEN ${usable} THEN points ELSE 0 END),0) AS available, COALESCE(SUM(CASE WHEN ${usable} THEN 0 ELSE points END),0) AS pending FROM rewards`).bind(now, now).first<{ available: number; pending: number }>();
    const members = await db.prepare(`SELECT COUNT(*) AS n FROM (SELECT owner FROM rewards GROUP BY owner HAVING SUM(CASE WHEN ${usable} THEN points ELSE 0 END)>0)`).bind(now).first<{ n: number }>();
    const held = (await db.prepare(`SELECT r.order_id AS orderId,-r.points AS points,r.created,o.status,o.created AS orderCreated,json_extract(o.data,'$.email') AS email FROM rewards r JOIN orders o ON o.id=r.order_id WHERE r.kind='redeem' AND o.status NOT IN ('paid','labeling','shipped','delivered') AND NOT EXISTS(SELECT 1 FROM rewards x WHERE x.order_id=r.order_id AND x.kind='return') ORDER BY r.created LIMIT 100`).all<{ orderId: string; points: number; created: number; status: string; orderCreated: number; email: string | null }>()).results;
    const available = Number(totals?.available || 0);
    return { available, availableValueCents: pointsValueCents(available, rules), pending: Number(totals?.pending || 0), members: Number(members?.n || 0), held };
}
