// Customer-facing BioMod identity only. Staff audit actors and transport addresses stay separate.
export const CUSTOMER_MAIL_NAME = 'Kim C.';
export const CUSTOMER_MAIL_TEAM = 'BioMod Customer Care';
export const CUSTOMER_MAIL_DISPLAY_NAME = CUSTOMER_MAIL_NAME + ' | ' + CUSTOMER_MAIL_TEAM;
export const CUSTOMER_MAIL_SIGNATURE_TEXT = CUSTOMER_MAIL_NAME + '\n' + CUSTOMER_MAIL_TEAM;
export const CUSTOMER_MAIL_SIGNATURE_HTML = '<p>' + CUSTOMER_MAIL_NAME + '<br>' + CUSTOMER_MAIL_TEAM + '</p>';
/** Replace only the display name. Preserve the configured mailbox and existing transport validation. */
export function customerMailFrom(sender: string, displayName: string = CUSTOMER_MAIL_DISPLAY_NAME): string {
    const match = /^(?:[^<>]+ <([^<>]+)>|([^<>]+))$/.exec(sender.trim());
    const address = match?.[1] || match?.[2];
    if (/[\x00-\x1f\x7f]/.test(sender) || !address || !/^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$/.test(address)) return sender;
    return displayName + ' <' + address + '>';
}

// Owner request, Dec 4 2026: the person who answers customers signs with their own name in place of
// "Kim C.". The name is one store setting (settings.customer_care_v1); the mailbox address never changes.
export const CUSTOMER_CARE_SETTING = 'customer_care_v1';
export type CustomerCare = { name: string; team: string; displayName: string; signatureText: string; signatureHtml: string };
// Letters, spaces, periods, apostrophes and hyphens only: nothing that can break a mail header or markup.
const CARE_NAME = /^\p{L}[\p{L}\p{M} .'-]{1,39}$/u;
/** A short name customers see, or null when the value is not safe to put in a From line. */
export function careNameOf(value: unknown): string | null {
    if (typeof value !== 'string' || value.length > 80) return null;
    const name = value.normalize('NFC').replace(/\s+/g, ' ').trim();
    return CARE_NAME.test(name) ? name : null;
}
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** The identity for one name. An unusable or missing name keeps the standing default. */
export function customerCareFor(name?: unknown): CustomerCare {
    const safe = careNameOf(name) || CUSTOMER_MAIL_NAME;
    return { name: safe, team: CUSTOMER_MAIL_TEAM, displayName: safe + ' | ' + CUSTOMER_MAIL_TEAM, signatureText: safe + '\n' + CUSTOMER_MAIL_TEAM, signatureHtml: '<p>' + escapeHtml(safe) + '<br>' + CUSTOMER_MAIL_TEAM + '</p>' };
}
/** The saved identity. A missing, unreadable or unsafe setting keeps the standing default, so mail never goes out unsigned. */
export async function customerCare(env: { DB: D1Database }): Promise<CustomerCare> {
    try {
        const row = await env.DB.prepare('SELECT value FROM settings WHERE key=?').bind(CUSTOMER_CARE_SETTING).first<{ value: string }>();
        return customerCareFor(row ? JSON.parse(row.value)?.name : null);
    } catch { return customerCareFor(null); }
}
