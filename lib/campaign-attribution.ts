/** Approved labels only. No URLs, referrers, ad click IDs, search terms or visitor IDs. */
export const CAMPAIGN_NAME = 'dec2026_audience_to_inquiry';
export const CAMPAIGN_SOURCES = ['linkedin', 'facebook', 'instagram'] as const;
export const CAMPAIGN_MEDIA = ['organic_social', 'paid_social'] as const;
export const CAMPAIGN_CONTENT = [
  'bm01_lot_before_label', 'bm02_purity_is_not_content', 'bm03_supplier_shortlist',
  'bm04_build_research_pack', 'bm05_batch_question', 'bm06_receiving_check',
  'bm07_processing_vs_delivery', 'bm08_research_supply_conversation', 'bm_paid_video_v1',
] as const;
export type CampaignAttribution = {
  source: typeof CAMPAIGN_SOURCES[number]; medium: typeof CAMPAIGN_MEDIA[number];
  campaign: typeof CAMPAIGN_NAME; content: typeof CAMPAIGN_CONTENT[number]; landedAt: number;
};
export const CAMPAIGN_VISIT_MS = 30 * 60 * 1000;
const fields = ['source', 'medium', 'campaign', 'content', 'landedAt'];
export function validCampaignAttribution(value: unknown, now = Date.now()): CampaignAttribution | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (Object.keys(v).length !== fields.length || !fields.every(k => Object.hasOwn(v,k)) ||
      !CAMPAIGN_SOURCES.includes(v.source as CampaignAttribution['source']) ||
      !CAMPAIGN_MEDIA.includes(v.medium as CampaignAttribution['medium']) || v.campaign !== CAMPAIGN_NAME ||
      !CAMPAIGN_CONTENT.includes(v.content as CampaignAttribution['content']) ||
      !Number.isSafeInteger(v.landedAt) || (v.landedAt as number) < now - CAMPAIGN_VISIT_MS || (v.landedAt as number) > now + 60000) return null;
  return { source: v.source, medium: v.medium, campaign: v.campaign, content: v.content, landedAt: v.landedAt } as CampaignAttribution;
}
type VisitContext = {search: string; storage: Pick<Storage,'getItem'|'setItem'|'removeItem'>; excluded: boolean};
const storageKey = 'bm_campaign_visit_v1', offKey = 'bm_campaign_off_v1';
export function captureCampaignVisit(context: VisitContext, now = Date.now()): CampaignAttribution | null {
  try {
    const { storage } = context, params = new URLSearchParams(context.search);
    if (context.excluded || params.getAll('measurement').includes('off') || storage.getItem(offKey)) {
      storage.removeItem(storageKey); storage.setItem(offKey,'1'); return null;
    }
    let prior: unknown = null;
    try { prior = JSON.parse(storage.getItem(storageKey) || 'null'); } catch { storage.removeItem(storageKey); }
    if ([...params.keys()].some(k => k.startsWith('utm_'))) {
      const keys = ['source','medium','campaign','content'];
      const candidate = keys.every(k => params.getAll('utm_'+k).length === 1)
        ? validCampaignAttribution(Object.fromEntries([...keys.map(k => [k,params.get('utm_'+k)]), ['landedAt',now]]), now) : null;
      if (!candidate) { storage.removeItem(storageKey); return null; }
      // Re-rendering the same tagged URL must never restart an expired visit.
      if (prior && typeof prior === 'object' && keys.every(k => (prior as Record<string,unknown>)[k] === candidate[k as keyof CampaignAttribution])) return validCampaignAttribution(prior,now);
      storage.setItem(storageKey,JSON.stringify(candidate)); return candidate;
    }
    return validCampaignAttribution(prior,now);
  } catch { return null; }
}
export function browserCampaignVisit(): CampaignAttribution | null {
  if (typeof window === 'undefined') return null;
  try {
    return captureCampaignVisit({search:window.location.search,storage:window.sessionStorage,
      excluded:Boolean((navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl || navigator.webdriver || navigator.doNotTrack === '1' || (window as Window & {doNotTrack?:string}).doNotTrack === '1')});
  } catch { return null; }
}
const actions = new Set(['contact','email-offer','checkout-contact','checkout','auth-register']);
export function campaignRequestBody(action: string, body: unknown, context?: VisitContext, now = Date.now()): unknown {
  if (!actions.has(action) || !body || typeof body !== 'object' || Array.isArray(body)) return body;
  const { marketingAttribution: _untrusted, ...rest } = body as Record<string,unknown>;
  const attribution = context ? captureCampaignVisit(context,now) : browserCampaignVisit();
  return attribution ? {...rest,marketingAttribution:attribution} : rest;
}
