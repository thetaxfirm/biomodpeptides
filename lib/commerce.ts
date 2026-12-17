import { batchSnapshot } from './batch-snapshot';
import { applyPromotion } from './promotions';
import { storedPromotions } from './promo-codes';
import { applySale } from './sales';
import { applyAvailability } from './availability';
import { products, Product } from './catalog';
import { all, one, setting, parse, runtime, database } from './runtime';
import { resolveProductBatches } from './product-batch';
import { coaHash } from './coa-delivery';
import { normalizeShippingOptions, defaultShippingOptions, type ShippingOptionsConfig } from './shipping-options';
import { packDiscounts, packSizes, fixedPackPrice, supportsPacks } from './packs';
import { defaultRewardsRules, rewardsRules, type RewardsRules } from './rewards-rules';
export type CartLine = {
    id: number;
    quantity: number;
    packId?: string;
    packSize?: number;
    packKind?: 'fixed' | 'mixed';
    presaleId?: string;
};
export type StoreConfig = {
    packDiscounts: Record<string, number | null>;
    shippingCents: number | null;
    freeShippingAt: number;
    shippingOptions: ShippingOptionsConfig;
    presalesEnabled: boolean;
    rewardsEnabled: boolean;
    rewards: RewardsRules;
    /** When the program was last switched on. Guest orders paid from then on earn points once they join an account. */
    rewardsSince?: number | null;
    affiliateEnabled: boolean;
};
export const defaultConfig: StoreConfig = { packDiscounts: { ...packDiscounts }, shippingCents: null, freeShippingAt: 20000, shippingOptions: defaultShippingOptions, presalesEnabled: false, rewardsEnabled: false, rewards: defaultRewardsRules, affiliateEnabled: false };
export async function config(): Promise<StoreConfig> { const stored = await setting<Partial<StoreConfig>>('store', {}); return { ...defaultConfig, ...stored, shippingOptions: normalizeShippingOptions(stored.shippingOptions, runtime()), rewards: rewardsRules(stored.rewards), packDiscounts: { ...defaultConfig.packDiscounts, ...stored.packDiscounts, '1': 0 } }; }
export async function catalog(withSales = true, includeAdmin = false): Promise<Product[]> {
    const rows = await all<{ id: number; data: string }>('SELECT id,data FROM product_overrides');
    const map = new Map(rows.map(r => [r.id, parse<Partial<Product>>(r.data, {})]));
    const editable = ['price', 'packPrices', 'sale', 'preorder', 'availability', 'inStock', 'purchasable', 'stockQuantity', 'maxQuantity', 'batch', 'publicationRelease'] as const;
    const merged = products.map(p => { const override = map.get(p.id) || {}; return { ...p, ...Object.fromEntries(editable.filter(key => override[key] !== undefined).map(key => [key, override[key]])) }; });
    const resolved = await resolveProductBatches(database(), merged);
    return Promise.all(resolved.map(async (p, index) => {
        const product = includeAdmin ? { ...p, ...(merged[index].batch ? { batch: merged[index].batch } : {}), publicationRelease: merged[index].publicationRelease, editVersion: await coaHash(rows.find(r => r.id === p.id)?.data || '') } : { ...p, ...(p.publicationRelease ? { publicationRelease: { lot: p.publicationRelease.lot } } : {}) };
        const available = applyAvailability(product);
        return withSales ? applySale(available) : available;
    }));
}
export function validateLines(value: unknown): CartLine[] {
    if (!Array.isArray(value) || value.length > 100) throw new Error('Your cart contains too many items.');
    return value.map(l => {
        if (!l || typeof l !== 'object' || !Number.isInteger(l.id) || !Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > 100000) throw new Error('Choose a quantity within the product’s order limit.');
        if (l.packId !== undefined && (typeof l.packId !== 'string' || !/^[a-zA-Z0-9-]{1,60}$/.test(l.packId) || !packSizes.includes(l.packSize))) throw new Error('Choose a valid pack.');
        if (l.packKind !== undefined && (!l.packId || !['fixed','mixed'].includes(l.packKind))) throw new Error('Choose a valid pack type.');
        return { id: l.id, quantity: l.quantity, ...(l.packId ? { packId: l.packId, packSize: l.packSize, packKind: l.packKind || 'mixed' } : {}), ...(typeof l.presaleId === 'string' && /^[a-zA-Z0-9-]{1,60}$/.test(l.presaleId) ? { presaleId: l.presaleId } : {}) };
    });
}
export async function quote(lines: CartLine[], promoCode?: unknown) {
    const [ps, cfg] = await Promise.all([catalog(), config()]);
    const byId = new Map(ps.map(p => [p.id, p]));
    const packed = new Map<string, CartLine[]>();
    let subtotal = 0;
    let discount = 0;
    const lineDiscount = new Map<CartLine, number>();
    const totalById = new Map<number, number>();
    for (const l of lines) {
        const p = byId.get(l.id);
        if (!p || !p.purchasable || !p.inStock)
            throw new Error('An item in your cart is no longer available. Please update your cart.');
        totalById.set(l.id, (totalById.get(l.id) || 0) + l.quantity);
        subtotal += p.price * l.quantity;
        if (l.packId)
            packed.set(l.packId, [...(packed.get(l.packId) || []), l]);
    }
    for (const [id, n] of totalById) {
        const p = byId.get(id)!;
        if (n > (p.maxQuantity ?? 100) || (p.stockQuantity != null && n > p.stockQuantity))
            throw new Error(`${p.name}: quantity exceeds current availability.`);
    }
    const campaignIds = new Set(lines.map(l => l.presaleId || ''));
    if (campaignIds.size > 1)
        throw new Error('Presale and regular products must be ordered separately.');
    if (lines[0]?.presaleId) {
        const row = await one<{
            data: string;
            active: number;
        }>('SELECT data,active FROM campaigns WHERE id=?', lines[0].presaleId);
        const c = parse<Record<string, any>>(row?.data, {});
        if (!cfg.presalesEnabled || !row?.active || !Number.isFinite(Date.parse(c.starts)) || !Number.isFinite(Date.parse(c.ends)) || Date.now() < Date.parse(c.starts) || Date.now() >= Date.parse(c.ends))
            throw new Error('This presale is not open.');
        if (lines.reduce((s, l) => s + l.quantity, 0) > (c.maxPerCustomer || 1))
            throw new Error('This presale exceeds the customer quantity limit.');
        if (lines.some(l => l.packId))
            throw new Error('Pack discounts are not available for presales.');
        if (lines.some(l => !(c.productIds || []).includes(l.id)))
            throw new Error('A product is not part of this presale.');
    }
    for (const ls of packed.values()) {
        const target = ls[0].packSize!;
        const kind = ls[0].packKind || 'mixed';
        if (!packSizes.includes(target as any) || ls.some(l => l.packSize !== target || (l.packKind || 'mixed') !== kind || !supportsPacks(byId.get(l.id)!)) || ls.reduce((s, l) => s + l.quantity, 0) !== target)
            throw new Error('Complete every slot in your pack.');
        if (kind === 'fixed' && ls.length !== 1) throw new Error('A fixed pack must contain one product.');
        const base = ls.reduce((s, l) => s + byId.get(l.id)!.price * l.quantity, 0);
        const savings = kind === 'fixed' ? base - fixedPackPrice(byId.get(ls[0].id)!, target) : Math.round(base * (cfg.packDiscounts[String(target)] ?? 0) / 100);
        discount += savings;
        let allocated = 0;
        ls.forEach((l, i) => {
            const amount = i === ls.length - 1 ? savings - allocated : Math.floor(savings * byId.get(l.id)!.price * l.quantity / base);
            lineDiscount.set(l, amount); allocated += amount;
        });
    }
    const priced = lines.map(l => ({ ...l, product: { ...byId.get(l.id)!, soldBatch: batchSnapshot(byId.get(l.id)!) }, lineTotal: byId.get(l.id)!.price * l.quantity - (lineDiscount.get(l) || 0) }));
    // Owner-added codes are read per quote so a code saved in administration prices the very next cart.
    const promotion = applyPromotion(priced, promoCode, await storedPromotions(database()));
    const packDiscount = discount;
    discount += promotion.promoDiscount;
    return { subtotal, discount, packDiscount, ...promotion, total: subtotal - discount, currency: 'USD' as const, config: cfg };
}
