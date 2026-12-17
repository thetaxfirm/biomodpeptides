// Rewards rules and arithmetic shared by the server and the browser. No dependencies.
// Rules are server-owned settings; a browser only asks to use its points, never an amount.
export type RewardsRules = {
    pointsPerDollar: number;      // points earned per $1 of products paid (after discounts; never shipping or tax)
    pointsPerDollarOff: number;   // points spent for each $1 of credit
    minimumRedeem: number;        // smallest number of points usable on one order
    maxPercentOfItems: number;    // credit may cover at most this share of the products total
    pendingDays: number;          // earned points become usable this many days after payment
};
export const defaultRewardsRules: RewardsRules = Object.freeze({ pointsPerDollar: 1, pointsPerDollarOff: 20, minimumRedeem: 100, maxPercentOfItems: 30, pendingDays: 14 });
/** Allowed whole-number range for each rule. */
export const rewardsRuleLimits: Readonly<Record<keyof RewardsRules, readonly [number, number]>> = Object.freeze({ pointsPerDollar: [1, 20], pointsPerDollarOff: [1, 1000], minimumRedeem: [1, 100000], maxPercentOfItems: [1, 100], pendingDays: [0, 90] });
const validRule = (key: keyof RewardsRules, value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= rewardsRuleLimits[key][0] && (value as number) <= rewardsRuleLimits[key][1];
/** Saved rules merged over the defaults. An invalid saved field falls back to its default. */
export function rewardsRules(saved: unknown): RewardsRules {
    const stored = saved && typeof saved === 'object' ? saved as Record<string, unknown> : {};
    return Object.fromEntries((Object.keys(defaultRewardsRules) as (keyof RewardsRules)[]).map(key => [key, validRule(key, stored[key]) ? stored[key] : defaultRewardsRules[key]])) as RewardsRules;
}
/** Dollar value of a number of points, in cents (whole dollars only). */
export const pointsValueCents = (points: number, rules: RewardsRules) => Math.floor(Math.max(0, points) / rules.pointsPerDollarOff) * 100;
/** Points earned on a products total paid, in cents. */
export const pointsEarned = (itemsCents: number, rules: RewardsRules) => Number.isSafeInteger(itemsCents) && itemsCents > 0 ? Math.floor(itemsCents * rules.pointsPerDollar / 100) : 0;
/** The most points one order can use: whole dollars, within the balance and the cap, or 0 below the minimum. */
export function redeemablePoints(available: number, itemsCents: number, rules: RewardsRules) {
    if (!Number.isSafeInteger(available) || !Number.isSafeInteger(itemsCents) || available <= 0 || itemsCents <= 0) return 0;
    const capDollars = Math.floor(itemsCents * rules.maxPercentOfItems / 100 / 100);
    const dollars = Math.min(Math.floor(available / rules.pointsPerDollarOff), capDollars);
    const points = dollars * rules.pointsPerDollarOff;
    return points >= rules.minimumRedeem ? points : 0;
}
/** Applies a credit after pack, sale and promo prices. Cumulative allocation reconciles every cent. */
export function applyRewardCredit<T extends { lineTotal: number }>(items: T[], savings: number) {
    const total = items.reduce((sum, item) => sum + item.lineTotal, 0);
    if (!Number.isSafeInteger(savings) || savings < 0 || savings > total) throw new Error('Your points credit could not be applied. Recalculate delivery.');
    let running = 0, allocated = 0;
    return items.map(item => {
        running += item.lineTotal;
        const cumulative = total > 0 ? Number(BigInt(running) * BigInt(savings) / BigInt(total)) : 0;
        const lineRewardDiscount = cumulative - allocated;
        allocated = cumulative;
        return { ...item, lineTotal: item.lineTotal - lineRewardDiscount, lineRewardDiscount };
    });
}
