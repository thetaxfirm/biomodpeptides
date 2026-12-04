// Wording and record shape for "Refer to Dr. Ash Taha" (owner request, Dec 3 2026). No imports: shared by the
// server (lib/request-referral.ts sends it) and the reply desk (shows the same words before sending).
export type RequestReferral = { id: string; to: string; cc: string[]; by: string; note: string; status: 'sending' | 'accepted' | 'failed'; at: number };
/** Who customers are referred to. settings.owner_referral_v1.email overrides the address; a bad setting falls back. */
export const referralOwner = { name: 'Dr. Ash Taha', intro: 'one of our founders', email: 'ash@biomodcompounds.com' } as const;
const text = (v: unknown) => typeof v === 'string' ? v : '';
const clean = (v: string) => v.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '').trim();
const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function referralOf(data: unknown): RequestReferral | null {
  const r = data && typeof data === 'object' ? (data as Record<string, unknown>).referral as Partial<RequestReferral> | undefined : undefined;
  if (!r || typeof r !== 'object' || !Number.isFinite(r.at) || !['sending', 'accepted', 'failed'].includes(String(r.status))) return null;
  return { id: text(r.id), to: text(r.to), cc: Array.isArray(r.cc) ? r.cc.map(text).filter(Boolean) : [], by: text(r.by), note: text(r.note), status: r.status as RequestReferral['status'], at: Number(r.at) };
}
/** The exact email the customer receives. Shown in the desk before sending. */
export function referralEmail(input: { customerName: string; staffName: string; note?: string }) {
  const first = clean(input.customerName).split(/\s+/)[0]?.slice(0, 60) || '';
  const note = clean(text(input.note)).slice(0, 600), staff = clean(input.staffName).slice(0, 60);
  const lines = [
    first ? `Hi ${first},` : 'Hello,',
    'Thank you for reaching out to BIOMOD.',
    `I would like to introduce you to ${referralOwner.name}, ${referralOwner.intro}. He is copied on this email and will work out an arrangement with you directly.`,
    ...(note ? [note] : []),
    'You can reply to this email to reach him.',
    ['Best regards,', ...(staff ? [staff] : []), 'BIOMOD'].join('\n'),
  ];
  return { subject: `Introduction to ${referralOwner.name}, BIOMOD`, text: lines.join('\n\n'), html: lines.map(l => `<p>${esc(l).replace(/\n/g, '<br>')}</p>`).join('') };
}

