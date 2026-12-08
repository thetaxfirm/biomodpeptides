import { validCampaignAttribution } from './campaign-attribution';
export type CampaignConversion = 'contact' | 'email_signup' | 'checkout_contact' | 'registration_request';
/** One attribution per existing business record, with no raw identifiers in this table or reports. */
export async function recordCampaignConversion(db: D1Database, kind: CampaignConversion, record: string, input: unknown, now = Date.now()): Promise<void> {
  const tags = validCampaignAttribution(input,now);
  if (!tags || !record) return;
  const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(kind+':'+record));
  const key = [...new Uint8Array(hash)].map(v=>v.toString(16).padStart(2,'0')).join('');
  await db.prepare(`INSERT OR IGNORE INTO campaign_conversion_attribution(kind,record_key,source,medium,campaign,content,created) VALUES(?,?,?,?,?,?,?)`)
    .bind(kind,key,tags.source,tags.medium,tags.campaign,tags.content,now).run();
}
/** Resubscribing an existing address is not a new signup. The original created timestamp is preserved. */
export async function recordNewEmailCampaign(db: D1Database, email: string, input: unknown, now: number): Promise<void> {
  if (!validCampaignAttribution(input,now)) return;
  const created = await db.prepare('SELECT created FROM email_signups WHERE email=?').bind(email).first<{created:number}>();
  if (created?.created === now) await recordCampaignConversion(db,'email_signup',email,input,now);
}
/** A metrics fault must never undo a saved inquiry, registration or checkout. No error details/PII logged. */
export async function bestEffortCampaignRecord(record: () => Promise<void>): Promise<void> {
  try { await record(); } catch { console.warn('Campaign attribution recording unavailable.'); }
}
