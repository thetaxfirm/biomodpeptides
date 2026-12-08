import { CAMPAIGN_NAME, CAMPAIGN_SOURCES, CAMPAIGN_MEDIA, CAMPAIGN_CONTENT } from './campaign-attribution';
import { calendarReportWindow, type ReportWindow } from './report-window';
import type { CampaignConversion } from './campaign-conversions';
type Labels = {source:string;medium:string;content:string};
export type CampaignReport = {
  asOf:number; window:ReportWindow; coverageStartedAt:number;
  conversions:(Labels & {kind:CampaignConversion;records:number})[];
  orders:(Labels & {environment:'live'|'sandbox'|'unknown';ordersCreated:number;confirmedPaid:number;grossRecordedCents:number;missingPaymentEvidence:number})[];
  limitations:string[];
};
type Dependencies = {requireAdmin:()=>Promise<unknown>;database:()=>D1Database};
// All interpolated values below are static source-controlled allowlists, never request parameters.
const literals = (values:readonly string[]) => values.map(v=>"'"+v+"'").join(',');
const labelsValid = `source IN (${literals(CAMPAIGN_SOURCES)}) AND medium IN (${literals(CAMPAIGN_MEDIA)}) AND campaign='${CAMPAIGN_NAME}' AND content IN (${literals(CAMPAIGN_CONTENT)})`;
const labels = ['source','medium','content'].map(k=>`CASE WHEN ${labelsValid} THEN ${k} ELSE 'unattributed' END AS ${k}`).join(',');
export async function campaignReport(deps:Dependencies,params:URLSearchParams,now=Date.now()):Promise<CampaignReport> {
  await deps.requireAdmin();
  const options = new URLSearchParams(params);
  if (!options.has('timeZone')) options.set('timeZone','America/Los_Angeles');
  const window = calendarReportWindow(options.get('days'),now,options,{defaultDays:14,allowedDays:[1,7,14,30,90],includeToday:true});
  try {
    const db=deps.database();
    const [coverage,conversions,orders] = await Promise.all([
      db.prepare('SELECT started_at FROM campaign_attribution_coverage WHERE id=1').first<{started_at:number}>(),
      db.prepare(`WITH normalized AS (SELECT ${labels},kind FROM campaign_conversion_attribution WHERE created>=? AND created<?)
        SELECT source,medium,content,kind,COUNT(*) records FROM normalized GROUP BY source,medium,content,kind ORDER BY source,medium,content,kind`).bind(window.start,window.end).all<CampaignReport['conversions'][number]>(),
      db.prepare(`WITH cohort AS (
        SELECT status,total,payment_ref,notification_id,CASE WHEN json_valid(data) THEN data ELSE '{}' END AS data
        FROM orders WHERE created>=? AND created<?
      ), extracted AS (
        SELECT *,json_extract(data,'$.marketingAttribution.source') source,json_extract(data,'$.marketingAttribution.medium') medium,
          json_extract(data,'$.marketingAttribution.campaign') campaign,json_extract(data,'$.marketingAttribution.content') content
        FROM cohort WHERE COALESCE(json_extract(data,'$.internalTest'),0)!=1
      ), normalized AS (
        SELECT ${labels},total,
          CASE json_extract(data,'$.environment') WHEN 'live' THEN 'live' WHEN 'authorizenet:live' THEN 'live'
            WHEN 'sandbox' THEN 'sandbox' WHEN 'authorizenet:sandbox' THEN 'sandbox' ELSE 'unknown' END environment,
          CASE WHEN status IN ('paid','labeling','shipped','delivered') THEN 1 ELSE 0 END paidStatus,
          CASE WHEN NULLIF(TRIM(payment_ref),'') IS NOT NULL AND NULLIF(TRIM(notification_id),'') IS NOT NULL THEN 1 ELSE 0 END proof
        FROM extracted
      ) SELECT source,medium,content,environment,COUNT(*) ordersCreated,
        SUM(CASE WHEN paidStatus=1 AND proof=1 THEN 1 ELSE 0 END) confirmedPaid,
        SUM(CASE WHEN paidStatus=1 AND proof=1 THEN total ELSE 0 END) grossRecordedCents,
        SUM(CASE WHEN paidStatus=1 AND proof=0 THEN 1 ELSE 0 END) missingPaymentEvidence
        FROM normalized GROUP BY source,medium,content,environment ORDER BY source,medium,content,environment`).bind(window.start,window.end).all<CampaignReport['orders'][number]>(),
    ]);
    if (!coverage || !Number.isSafeInteger(coverage.started_at)) throw new Error('Missing coverage');
    return {asOf:now,window,coverageStartedAt:coverage.started_at,conversions:conversions.results,orders:orders.results,limitations:[
      'Preset periods include today through the refresh time; today is provisional. Custom dates include complete days only.',
      'Campaign collection began with this release. Earlier conversion attribution is unavailable and is never backfilled.',
      'Labels are client-provided and best-effort. They are not proof of a platform click, paid placement, unique person or causal acquisition.',
      'Forms count saved submissions, not qualified leads. Registration requests are not verified members. Do not sum stages as unique leads.',
      'Orders are grouped by order creation time. Confirmed payment counts use current stored paid status plus payment and notification references; payment may occur later.',
      'Only the live environment represents live payments. Sandbox and unknown remain separate. Internal test orders are excluded.',
      'Gross recorded amounts include order charges and are not net revenue, profit or ROAS. Refund adjustments and ad spend are not reconciled here.',
      'Unattributed includes missing tags, opt-outs, expired visits and pre-release orders. Zero recorded attribution does not prove zero activity.',
    ]};
  } catch { throw new Error('Campaign report unavailable. Totals are unknown; please retry.'); }
}
