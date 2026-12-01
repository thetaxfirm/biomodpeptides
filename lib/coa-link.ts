// Owner rule, December 1, 2026: "Request by email" never emails the customer by itself. The request is saved for
// the reply desk and a person sends the COA. Links sent before that date still open until they expire, and the
// PDF is served only after its hash is re-verified.
import { coaEmail, coaHash, coaReportByHash, normalizeLot, resolveLotOriginal, readCoaOriginal, verifiedCoaAttachment, type OriginalCoaMetadata } from './coa-delivery';
export { normalizeLot } from './coa-delivery';
import { loadCoaBatchContext } from './product-batch';
import { CUSTOMER_MAIL_SIGNATURE_TEXT, CUSTOMER_MAIL_SIGNATURE_HTML } from './customer-mail';
import { enqueueRequestAlert, processCoaOutbox, type CoaEnvironment } from './coa-outbox';

export const COA_LINK_DAYS = 30;
type Dependencies = { now?: () => number; fetch?: typeof fetch; uuid?: () => string; random?: () => string };
export class CoaLinkError extends Error { constructor(message: string, readonly status = 400) { super(message); this.name = 'CoaLinkError'; } }
const esc = (v: string) => v.replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
export const coaLinkUrl = (id: string, secret: string) => `https://trybiomod.com/api/coa-file/${id}.${secret}`;

/** The original report attached to this product's current lot, or null. */
export async function currentCoaFor(db: D1Database, productId: number): Promise<OriginalCoaMetadata | null> {
    const { originals, associations } = await loadCoaBatchContext(db);
    const association = associations.find(a => a.productId === productId);
    if (!association?.coaAvailable || !association.reportRef?.startsWith('private:')) return null;
    return coaReportByHash(association.reportRef.slice('private:'.length), originals, associations);
}

/**
 * Owner rule (Oct 14, 2026), after a wrong-lot COA went to an expo buyer: the COA follows the lot printed on the
 * customer's vial, never the product page they happened to be on. Returns the verified report for that lot,
 * which may belong to another size or product, or null when no report for that lot is on file.
 */
export async function coaForLabelLot(db: D1Database, productId: number, lot: string): Promise<{ report: OriginalCoaMetadata | null; current: OriginalCoaMetadata | null }> {
    const current = await currentCoaFor(db, productId);
    const { originals, associations } = await loadCoaBatchContext(db);
    const report = resolveLotOriginal(lot, originals, associations);
    // Duplicate lot records require one explicit saved association, never a first-match guess.
    return { report: report && Number.isSafeInteger(report.productId) && associations.some(a => a.productId === report.productId) ? report : null, current };
}

export function coaLinkEmail(report: OriginalCoaMetadata, link: string) {
    const subject = `Your COA: ${report.productName} / lot ${report.lot}`;
    const text = `Here is the original Certificate of Analysis you requested for ${report.productName} (${report.strength}), lot ${report.lot}.\n\nOpen the COA: ${link}\n\nThe link works for ${COA_LINK_DAYS} days. Compare the lot on the report with the lot on your vial. For laboratory research use only. Questions? Reply to this email.\n\n${CUSTOMER_MAIL_SIGNATURE_TEXT}`;
    const html = '<div style="font-family:Arial,sans-serif;color:#141414;max-width:520px;margin:0 auto;padding:20px">'
        + '<p style="font-size:20px;font-weight:bold;color:#2b1030;letter-spacing:2px;margin:0 0 16px">BIOMOD</p>'
        + `<p>Here is the original Certificate of Analysis you requested for <strong>${esc(report.productName)}</strong> (${esc(report.strength)}), lot <strong>${esc(report.lot)}</strong>.</p>`
        + `<p><a href="${esc(link)}" style="display:inline-block;background:#2b1030;color:#fbf1ea;padding:11px 18px;border-radius:6px;text-decoration:none;font-weight:bold">Open the COA</a></p>`
        + `<p style="font-size:13px;color:#5c5c5c">The link works for ${COA_LINK_DAYS} days. Compare the lot on the report with the lot on your vial.</p>`
        + '<p style="font-size:12px;color:#5c5c5c">For laboratory research use only. Questions? Reply to this email.</p>' + CUSTOMER_MAIL_SIGNATURE_HTML + '</div>';
    return { subject, text, html };
}

/** Saves the request for the reply desk. Emails the customer nothing. Throws CoaLinkError with a customer-safe message. */
export async function sendCoaLink(env: CoaEnvironment, input: { productId: unknown; email: unknown; lot?: unknown }, deps: Dependencies = {}) {
    const email = coaEmail(input.email);
    if (!email) throw new CoaLinkError('Enter a valid email address.');
    const productId = Number(input.productId);
    if (!Number.isSafeInteger(productId) || productId <= 0) throw new CoaLinkError('Choose a product.');
    const lot = normalizeLot(input.lot);
    if (!lot) throw new CoaLinkError('Enter the lot number printed on your vial (after LOT:).');
    const { report, current } = await coaForLabelLot(env.DB, productId, lot);
    // Owner rule (Oct 14): only the on-request HEAT products are emailed. Everything else is read on the page.
    if (!current) throw new CoaLinkError('This COA cannot be sent by email yet. Contact us and we will send it.', 404);
    // Owner rule (Dec 1, 2026): no automatic COA email. Every request goes to the reply desk and a person answers it.
    return queueLotReview(env, { email, productId, productName: current.productName, lot, currentLot: current.lot, report }, deps);
}

/** Every COA request is saved for the reply desk and the team is alerted. Nothing is emailed to the customer automatically. */
async function queueLotReview(env: CoaEnvironment, input: { email: string; productId: number; productName: string; lot: string; currentLot: string; report: OriginalCoaMetadata | null }, deps: Dependencies) {
    const now = (deps.now || Date.now)();
    const found = input.report ? `The report on file for lot ${input.lot} is ${input.report.productName} (${input.report.strength}).` : `No report for lot ${input.lot} is on file.`;
    const data = { name: input.email, email: input.email, subject: `COA request: lot ${input.lot} (${input.productName} page)`,
        message: `Lot printed on the customer's vial: ${input.lot}. They asked from the ${input.productName} page, whose current lot is ${input.currentLot}. ${found} Nothing was sent automatically. Confirm the product and lot before sending a COA.`,
        labelLot: input.lot, pageProductId: input.productId, origin: 'coa-link' };
    const id = (deps.uuid || (() => crypto.randomUUID()))();
    await env.DB.prepare('INSERT INTO requests(id,owner,kind,data,status,created) VALUES(?,?,?,?,?,?)').bind(id, null, 'contact', JSON.stringify(data), 'new', now).run();
    const alertDeps = { now: deps.now, fetch: deps.fetch };
    // The saved request stands even if the staff alert cannot be queued or sent.
    await enqueueRequestAlert(env, id, alertDeps).then(() => processCoaOutbox(env, { requestId: id, purpose: 'request-alert', limit: 1 }, alertDeps)).catch(() => undefined);
    return { productName: input.productName, lot: input.report?.lot || input.lot, otherProduct: false, review: true };
}

/** Returns the verified original PDF for a valid, unexpired link. Never reveals why a link failed. */
export async function openCoaLink(env: CoaEnvironment, token: string, deps: Dependencies = {}) {
    const match = /^([a-f0-9-]{36})\.([a-f0-9]{64})$/.exec(token);
    if (!match) return null;
    const row = await env.DB.prepare("SELECT data,status FROM requests WHERE id=? AND kind='coa_link'").bind(match[1]).first<{ data: string; status: string }>();
    if (!row || row.status !== 'sent') return null;
    let data: Record<string, any>;
    try { data = JSON.parse(row.data); } catch { return null; }
    const given = await coaHash(match[2]);
    if (typeof data.tokenHash !== 'string' || data.tokenHash.length !== given.length) return null;
    let diff = 0; for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ data.tokenHash.charCodeAt(i);
    if (diff || !(Number(data.expires) > (deps.now || Date.now)())) return null;
    const { originals } = await loadCoaBatchContext(env.DB);
    const metadata = originals.find(r => r.sha256 === data.sha256 && r.productId === data.productId && r.lot === data.lot);
    const original = metadata && await readCoaOriginal(env.DB, metadata);
    if (!original) return null;
    const pdf = await verifiedCoaAttachment(original).catch(() => null);
    if (!pdf) return null;
    await env.DB.prepare("UPDATE requests SET data=json_set(data,'$.opens',coalesce(json_extract(data,'$.opens'),0)+1,'$.lastOpened',?) WHERE id=?").bind((deps.now || Date.now)(), match[1]).run().catch(() => undefined);
    return { filename: pdf.filename, bytes: Uint8Array.from(atob(pdf.content), c => c.charCodeAt(0)) };
}
