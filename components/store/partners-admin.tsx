'use client';
// The owner's Partners page (owner, Nov 30 2026: "organize this so it's simple and organized and
// functional and covers all our bases like IRS tax stuff, and get the person to sign up").
//
// One page read top to bottom: is the program ready, add a person, one row per person showing where
// they are and the single next thing to do, then pay and taxes. Every action posts to the same two
// endpoints the earlier screens used; nothing about storage, signing or commission changed.
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Agreement, Member } from '@/lib/affiliate-program';
import {
    partnerCode, commissionBps, percentText, channelsText, invitationMessage,
    DEFAULT_HOLD_DAYS, DEFAULT_PAYOUT_METHODS, DEFAULT_CHANNELS, MAX_DISCOUNT_PERCENT, MAX_NOTE_LENGTH,
    type InviteTerms,
} from '@/lib/affiliate-invite-terms';
import { Field } from './primitives';
import styles from './partners-admin.module.css';

type Invitation = {
    email: string; active: number; created: number; updated: number; name: string | null; code: string | null;
    discount_percent: number | null; commission_bps: number | null; hold_days: number | null; payout_methods: string | null; channels: string | null;
    member: string | null; email_status: string | null; emailed: number | null;
};
type Earning = { owner?: string; originalBasisCents: number; orderId: string; code: string; created: number; basisCents: number; commissionCents: number; state: string; availableAt: number };
type Program = {
    open: boolean; agreement: Agreement | null; agreementDocument?: { version: string; title: string; body: string };
    invitations?: Invitation[]; members?: Member[]; earnings: Earning[]; canPublish?: boolean; mailReady?: boolean;
    events?: { id: string; action: string; created: number }[];
};
type Tax = { owner: string; legal_name: string; business_name: string; classification: string; tin_type: string; tin_last4: string; address: string; phone: string; status: string; review_note: string; updated: number };
type IdDoc = { id: string; owner?: string; side: string; bytes: number; created: number };
type Sale = { id: string; owner: string; sold_on: string; basis_cents: number; commission_bps: number; commission_cents: number; code: string; note: string };
type Payout = { id: string; owner: string; amount_cents: number; paid_on: string; method: string; reference: string; note: string };
type Offer = { id: string; owner: string; code: string | null; discount_percent: number | null; commission_bps: number; hold_days: number; payout_methods: string; channels: string; created: number; accepted: number | null };
type Report = { year: number; thresholdCents: number; rows: { owner: string; total: number; payments: number; name: string; email: string; legal_name: string | null; tin_type: string | null; tin_last4: string | null; reportable: boolean; warnings: string[] }[] };
type Paperwork = {
    canOwn: boolean; vaultReady: boolean; taxes: Tax[]; ids: IdDoc[]; signatures: { id: string; owner: string; schedule_id: string; typed_name: string; signed: number }[];
    offers: Offer[]; talkingPoints: { id: string; version: string; title: string; body: string; created: number } | null;
    defaultTalkingPoints: { version: string; title: string; body: string }; manualSales: Sale[]; payouts: Payout[]; report1099: Report; years: number[];
};
type Person = {
    key: string; email: string; name: string; invitation?: Invitation; member?: Member; offer?: Offer; tax?: Tax; ids: IdDoc[];
    signature?: Paperwork['signatures'][number]; sales: Sale[]; payouts: Payout[]; terms: InviteTerms | null;
};
type Draft = { email: string; name: string; discount: string; commission: string; code: string; hold: string; methods: string; online: boolean; inPerson: boolean };
type PanelKind = 'email' | 'tax' | 'approve' | 'more';

const blank: Draft = { email: '', name: '', discount: '', commission: '', code: '', hold: String(DEFAULT_HOLD_DAYS), methods: DEFAULT_PAYOUT_METHODS, online: true, inPerson: true };
const money = (cents: number) => (cents < 0 ? '-$' : '$') + (Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toISOString().slice(0, 10);
const when = (value: number) => new Date(value).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const PROGRAM = '/api/affiliates?admin=1', PAPERWORK = '/api/affiliates/onboarding?admin=1';

async function request<T>(url: string, body?: unknown): Promise<T & { message?: string }> {
    const response = await fetch(url, { method: body ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
    const data = await response.json().catch(() => ({ error: 'The server did not respond. Try again.' })) as T & { message?: string; error?: string };
    if (!response.ok) throw Error(data.error || 'Could not save. Try again.');
    return data;
}
const invitationTerms = (row: Invitation): InviteTerms | null => !row.code || row.discount_percent == null || row.commission_bps == null ? null : {
    name: row.name || row.email, code: row.code, discountPercent: row.discount_percent, commissionBps: row.commission_bps,
    holdDays: row.hold_days ?? DEFAULT_HOLD_DAYS, payoutMethods: row.payout_methods || DEFAULT_PAYOUT_METHODS,
    channels: (row.channels || DEFAULT_CHANNELS.join(',')).split(',').filter(Boolean),
};
const offerTerms = (name: string, offer?: Offer): InviteTerms | null => !offer?.code || offer.discount_percent == null ? null : {
    name, code: offer.code, discountPercent: offer.discount_percent, commissionBps: offer.commission_bps, holdDays: offer.hold_days,
    payoutMethods: offer.payout_methods, channels: offer.channels.split(',').filter(Boolean),
};

/** Everyone the program knows about, one entry each: an invitation, the partner record it became, or both. */
export function people(program: Program, paperwork: Paperwork): Person[] {
    const members = program.members || [], used = new Set<string>(), list: Person[] = [];
    const forMember = (member: Member, invitation?: Invitation): Person => {
        const offer = paperwork.offers.find(o => o.owner === member.owner);
        return {
            key: member.email.toLowerCase(), email: member.email, name: member.name, invitation, member, offer,
            tax: paperwork.taxes.find(t => t.owner === member.owner), ids: paperwork.ids.filter(d => d.owner === member.owner),
            signature: paperwork.signatures.find(s => s.owner === member.owner && s.schedule_id === offer?.id),
            sales: paperwork.manualSales.filter(s => s.owner === member.owner), payouts: paperwork.payouts.filter(x => x.owner === member.owner),
            terms: offerTerms(member.name, offer) || (invitation ? invitationTerms(invitation) : null),
        };
    };
    for (const invitation of program.canPublish ? program.invitations || [] : []) {
        const member = members.find(m => m.email.toLowerCase() === invitation.email.toLowerCase());
        if (member) { used.add(member.owner); list.push(forMember(member, invitation)); }
        else list.push({ key: invitation.email.toLowerCase(), email: invitation.email, name: invitation.name || '', invitation, ids: [], sales: [], payouts: [], terms: invitationTerms(invitation) });
    }
    for (const member of members) if (!used.has(member.owner)) list.push(forMember(member));
    return list;
}

export type Stage = { done: boolean[]; current: number; mine: boolean; label: string; action: '' | 'terms' | 'email' | 'copy' | 'tax' | 'approve' | 'offer'; button: string; closed?: boolean };
/** Where one person is, and whose move it is. The five steps are the ones named on the page. */
export function stageOf(person: Person, ready: { mail: boolean; open: boolean }): Stage {
    const { invitation, member, tax, signature, offer } = person;
    const emailed = invitation?.email_status === 'accepted';
    const done = [
        Boolean(person.terms), emailed || Boolean(member), Boolean(member),
        Boolean(signature && tax?.status === 'verified'), member?.status === 'approved',
    ];
    const current = done.indexOf(false);
    const stage = (mine: boolean, label: string, action: Stage['action'] = '', button = ''): Stage => ({ done, current, mine, label, action, button });
    if (member?.status === 'approved') return stage(false, 'Approved. New orders with their code earn commission.');
    if (member?.status === 'rejected' || member?.status === 'suspended') return { ...stage(false, member.status === 'rejected' ? 'Not approved.' : 'Suspended. Their code earns nothing while suspended.'), closed: true };
    if (!member && invitation && !invitation.active) return { ...stage(false, 'Removed.' + (person.terms ? ' Code ' + person.terms.code + ' is switched off.' : '')), closed: true };
    if (!member) {
        if (!person.terms) return stage(true, 'No name, discount or commission yet.', 'terms', 'Set terms');
        if (!emailed) return ready.mail && ready.open ? stage(true, 'Terms saved. The invitation has not been sent.', 'email', 'Email the invitation')
            : stage(true, 'Terms saved. Copy the invitation and send it yourself.', 'copy', 'Copy invitation');
        return stage(false, 'Invitation emailed ' + when(invitation!.emailed!) + '. Waiting for them to sign up.');
    }
    if (!offer?.code) return stage(true, 'They signed up before terms were set.', 'offer', 'Set terms');
    if (tax?.status === 'submitted') return stage(true, 'Their tax form is in. Check it against the license photo.', 'tax', 'Check tax form');
    if (signature && tax?.status === 'verified') return stage(true, 'Everything is signed and checked.', 'approve', 'Approve');
    const missing = [!tax && 'tax form', tax?.status === 'rejected' && 'corrected tax form', !person.ids.length && 'license photo', !signature && 'signature'].filter(Boolean);
    return stage(false, 'Waiting on them: ' + missing.join(', ') + '.');
}
const STEPS = ['Terms set', 'Invitation sent', 'Signed up', 'Tax form, ID, signature', 'Approved, earning'];

export function PartnersAdmin() {
    const [program, setProgram] = useState<Program | null>(null), [paperwork, setPaperwork] = useState<Paperwork | null>(null);
    const [loadError, setLoadError] = useState(''), [busy, setBusy] = useState(false);
    // Where the last confirmation or error belongs: 'form', 'documents', 'taxes' or a person's key,
    // so it is read beside the button that caused it.
    const [notice, setNotice] = useState<{ at: string; error?: string; message?: string }>({ at: '' });
    const [draft, setDraft] = useState<Draft>(blank), [editing, setEditing] = useState<string | null>(null), [ownCode, setOwnCode] = useState(false);
    const [panel, setPanel] = useState<{ key: string; kind: PanelKind } | null>(null), [note, setNote] = useState('');
    const [report, setReport] = useState<Report | null>(null), [revealed, setRevealed] = useState<Record<string, string>>({});
    const [documentsOpen, setDocumentsOpen] = useState(false);
    const formRef = useRef<HTMLFormElement>(null), documentsRef = useRef<HTMLDetailsElement>(null);

    const apply = useCallback(([nextProgram, nextPaperwork]: [Program, Paperwork]) => {
        setProgram(nextProgram); setPaperwork(nextPaperwork); setLoadError('');
        // Keep an earlier tax year on screen if the owner chose one; otherwise follow the current year.
        setReport(current => current && current.year !== nextPaperwork.report1099.year ? current : nextPaperwork.report1099);
    }, []);
    const failed = (e: unknown) => setLoadError(e instanceof Error ? e.message : 'The partner program could not be loaded.');
    const fetchAll = () => Promise.all([request<Program>(PROGRAM), request<Paperwork>(PAPERWORK)]);
    const load = () => fetchAll().then(apply).catch(failed);
    useEffect(() => { let live = true; fetchAll().then(d => { if (live) apply(d); }).catch(e => { if (live) failed(e); }); return () => { live = false; }; }, [apply]);

    async function run(at: string, url: string, body: Record<string, unknown>, after?: () => void) {
        setBusy(true); setNotice({ at });
        try { const result = await request<object>(url, body); after?.(); await load(); setNotice({ at, message: result.message || 'Saved.' }); return true; }
        catch (e) { setNotice({ at, error: e instanceof Error ? e.message : 'Could not save. Try again.' }); return false; }
        finally { setBusy(false); }
    }
    const said = (at: string) => notice.at !== at ? null : notice.error ? <p role="alert" className="notice error">{notice.error}</p> : notice.message ? <p role="status" className={styles.saved}>{notice.message}</p> : null;
    const posted = (at: string, url: string, build: (v: Record<string, string>) => Record<string, unknown>, after?: () => void) => (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault(); const form = e.currentTarget;
        void run(at, url, build(Object.fromEntries(new FormData(form)) as Record<string, string>), () => { form.reset(); after?.(); });
    };

    if (!program || !paperwork) return <section className={'affiliate-program ' + styles.page}><h2>Partners</h2>
        {loadError ? <p role="alert">{loadError} <button type="button" className="text-button" onClick={() => void load()}>Try again</button></p> : <p role="status">Loading partners…</p>}</section>;

    const papers: Paperwork = paperwork;
    const owner = Boolean(program.canPublish), agreement = program.agreement;
    const terms = agreement ? { minimumPayoutCents: agreement.minimum_payout_cents, payoutSchedule: agreement.payout_schedule } : null;
    const ready = { mail: Boolean(program.mailReady), open: program.open };
    const everyone = people(program, papers), active = everyone.filter(p => !stageOf(p, ready).closed), closed = everyone.filter(p => stageOf(p, ready).closed);
    const points = papers.talkingPoints || papers.defaultTalkingPoints;
    const years = [...new Set([new Date().getUTCFullYear(), ...papers.years])].sort((a, b) => b - a);

    // ---- Add a partner / set terms -------------------------------------------------------------
    const set = (patch: Partial<Draft>) => setDraft(current => {
        const next = { ...current, ...patch };
        if (!ownCode && patch.code === undefined) next.code = partnerCode(next.name, Number(next.discount));
        return next;
    });
    const discount = Number(draft.discount), commission = Number(draft.commission), code = draft.code.trim().toUpperCase();
    const discountOk = draft.discount.trim() !== '' && Number.isInteger(discount) && discount >= 1 && discount <= MAX_DISCOUNT_PERCENT;
    const commissionOk = draft.commission.trim() !== '' && Number.isFinite(commission) && commission >= 0 && commission <= 100;
    const codeOk = /^[A-Z0-9]{3,40}$/.test(code);
    const complete = Boolean(draft.email.trim() && draft.name.trim() && discountOk && commissionOk && codeOk);
    const editingMember = editing ? everyone.find(p => p.key === editing)?.member : undefined;

    function begin(person: Person | null) {
        setNotice({ at: '' }); setPanel(null);
        if (!person) { setEditing(null); setOwnCode(false); setDraft(blank); return; }
        const t = person.terms, channels = t?.channels || [...DEFAULT_CHANNELS];
        const next: Draft = {
            email: person.email, name: person.name || '', discount: t ? String(t.discountPercent) : '', commission: t ? percentText(t.commissionBps) : '', code: t?.code || '',
            hold: String(t?.holdDays ?? DEFAULT_HOLD_DAYS), methods: t?.payoutMethods || DEFAULT_PAYOUT_METHODS, online: channels.includes('online'), inPerson: channels.includes('in_person'),
        };
        setEditing(person.key); setOwnCode(Boolean(t?.code) && t!.code !== partnerCode(next.name, Number(next.discount))); setDraft(next);
        formRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
        formRef.current?.querySelector<HTMLInputElement>(person.name ? 'input[name=discount]' : 'input[name=name]')?.focus({ preventScroll: true });
    }
    function saveTerms(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (busy) return;
        // The browser has already asked for the empty fields; these are the two it cannot judge.
        if (!codeOk) { setNotice({ at: 'form', error: 'A code is 3 to 40 letters and digits, such as LUPE10.' }); return; }
        if (!draft.online && !draft.inPerson) { setNotice({ at: 'form', error: 'Choose where the code works: online, in person or both.' }); return; }
        if (!complete) { setNotice({ at: 'form', error: 'Check the discount (a whole number from 1 to ' + MAX_DISCOUNT_PERCENT + ') and the commission (0 to 100).' }); return; }
        const channels = [draft.online && 'online', draft.inPerson && 'in_person'].filter(Boolean), key = draft.email.trim().toLowerCase();
        const done = () => { setEditing(null); setOwnCode(false); setDraft(blank); };
        // Someone who already signed up gets the terms as a new offer to sign; anyone else as their invitation.
        if (editingMember) void run(key, PAPERWORK, { action: 'offer', owner: editingMember.owner, code, discountPercent: discount, commissionBps: commissionBps(commission), holdDays: Number(draft.hold), payoutMethods: draft.methods, channels }, done);
        else void run(key, PROGRAM, { action: 'inviteTerms', email: draft.email.trim(), name: draft.name, code, discountPercent: discount, commissionBps: commissionBps(commission), holdDays: Number(draft.hold), payoutMethods: draft.methods, channels }, done)
            // Straight on to the email, so saving and sending read as one job.
            .then(ok => { if (ok && ready.mail && ready.open) { setNote(''); setPanel({ key, kind: 'email' }); } });
    }

    // ---- One person ---------------------------------------------------------------------------
    const toggle = (key: string, kind: PanelKind) => { setNotice({ at: '' }); setNote(''); setPanel(panel?.key === key && panel.kind === kind ? null : { key, kind }); };
    async function copy(text: string, at: string) {
        try { await navigator.clipboard.writeText(text); setNotice({ at, message: 'Invitation copied. Paste it into an email or a text.' }); }
        catch { setNotice({ at, error: 'This browser would not copy it. Open “Email the invitation” and copy the text yourself.' }); }
    }
    function remove(person: Person) {
        if (!window.confirm('Remove the invitation for ' + (person.name || person.email) + '?\n\n' + (person.terms ? 'Their code ' + person.terms.code + ' is switched off. It stays in the Promo codes list.' : 'They will no longer be able to sign up.'))) return;
        void run(person.key, PROGRAM, { action: 'invite', email: person.email, active: false }, () => { if (editing === person.key) begin(null); setPanel(null); });
    }
    async function reveal(ownerId: string, at: string) {
        try {
            const r = await fetch('/api/affiliates/vault?tin=' + encodeURIComponent(ownerId), { cache: 'no-store' }); const d = await r.json() as { tin: string; error?: string };
            if (!r.ok) throw Error(d.error);
            setRevealed(v => ({ ...v, [ownerId]: d.tin })); setTimeout(() => setRevealed(v => { const n = { ...v }; delete n[ownerId]; return n; }), 30000);
        } catch (e) { setNotice({ at, error: e instanceof Error && e.message ? e.message : 'The number could not be opened.' }); }
    }
    async function loadYear(year: number) {
        try { const r = await fetch('/api/affiliates/vault?report1099=' + year, { cache: 'no-store' }); const d = await r.json() as Report & { error?: string }; if (!r.ok) throw Error(d.error); setReport(d); setNotice({ at: '' }); }
        catch (e) { setNotice({ at: 'taxes', error: e instanceof Error && e.message ? e.message : 'That year could not be loaded.' }); }
    }
    function openDocuments() { setDocumentsOpen(true); requestAnimationFrame(() => documentsRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })); }

    function row(person: Person): ReactNode {
        const stage = stageOf(person, ready), { member, tax, offer, signature } = person, at = person.key;
        const invite = person.terms && terms && person.invitation?.active && !member ? invitationMessage({ terms: person.terms, program: terms, email: person.email, note: panel?.key === at && panel.kind === 'email' ? note : '' }) : null;
        const shown = panel?.key === at ? panel.kind : null;
        const act = () => stage.action === 'terms' || stage.action === 'offer' ? begin(person) : stage.action === 'copy' ? invite && void copy(invite.text, at) : toggle(at, stage.action as PanelKind);
        const address = tax ? JSON.parse(tax.address) as { line1: string; city: string; state: string; zip: string } : null;
        const changedSinceEmail = Boolean(!member && person.invitation?.emailed && person.invitation.email_status === 'accepted' && person.invitation.updated > person.invitation.emailed);
        return <article className={styles.person} key={at} aria-label={person.name || person.email}>
            <div className={styles.who}>
                <h4>{person.name ? <>{person.name} <span className={styles.address}>{person.email}</span></> : person.email}</h4>
                {person.terms && <p><strong className={styles.code}>{person.terms.code}</strong> · customers get {person.terms.discountPercent}% off · {person.name || 'partner'} earns {percentText(person.terms.commissionBps)}% of each sale</p>}
                <p className={stage.mine ? undefined : styles.meta}>{stage.label}{changedSinceEmail ? ' The terms changed after that. Send it again so they have the current ones.' : ''}
                    {person.invitation?.email_status === 'failed' && !member ? ' The last invitation email was rejected by the mail provider. Check the address.' : ''}</p>
                {!stage.closed && <ol className={styles.steps} aria-label="Progress">{STEPS.map((step, index) =>
                    <li key={step} data-state={stage.done[index] ? 'done' : index === stage.current ? 'now' : 'later'}>{stage.done[index] ? '✓ ' : (index + 1) + '. '}{step}</li>)}</ol>}
            </div>
            <div className={styles.next}>
                {stage.action && (owner || stage.action === 'tax' || stage.action === 'approve') ? <><span className={styles.meta}>Your move</span><button type="button" className="button button-dark" disabled={busy} onClick={act} aria-expanded={['email', 'tax', 'approve'].includes(stage.action) ? shown === stage.action : undefined}>{stage.button}</button></>
                    : !stage.closed && member?.status !== 'approved' && <span className={styles.meta}>Their move</span>}
                {stage.closed && !member && owner && <button type="button" className="text-button" disabled={busy} onClick={() => begin(person)}>Invite again</button>}
                {(owner || member) && !(stage.closed && !member) && <button type="button" className="text-button" disabled={busy} aria-expanded={shown === 'more'} onClick={() => toggle(at, 'more')}>More</button>}
            </div>

            {shown === 'email' && invite && <div className={styles.panel}>
                <p><strong>To:</strong> {person.email}<br/><strong>Subject:</strong> {invite.subject}</p>
                <label className="field">Add a line of your own (optional)
                    <textarea rows={2} maxLength={MAX_NOTE_LENGTH} value={note} placeholder="Great meeting you last week." onChange={e => setNote(e.target.value)}/>
                </label>
                <pre className={styles.message}>{invite.text}</pre>
                <div className={styles.actions}>
                    <button type="button" className="button button-dark" disabled={busy} onClick={() => void run(at, PROGRAM, { action: 'inviteEmail', email: person.email, note }, () => { setPanel(null); setNote(''); })}>{busy ? 'Sending…' : 'Send this email'}</button>
                    <button type="button" className="text-button" disabled={busy} onClick={() => void copy(invite.text, at)}>Copy it instead</button>
                    <button type="button" className="text-button" disabled={busy} onClick={() => setPanel(null)}>Not now</button>
                </div>
            </div>}

            {shown === 'tax' && member && tax && address && <div className={styles.panel}>
                <p><strong>Form W-9</strong></p>
                <dl className={styles.facts}>
                    <dt>Legal name</dt><dd>{tax.legal_name}{tax.business_name ? ' (' + tax.business_name + ')' : ''}</dd>
                    <dt>{tax.tin_type === 'ein' ? 'EIN' : 'Social Security number'}</dt><dd>{revealed[member.owner] || '•••••' + tax.tin_last4} {papers.canOwn && !revealed[member.owner] && <button type="button" className="text-button" onClick={() => void reveal(member.owner, at)}>Show full number</button>}</dd>
                    <dt>Address</dt><dd>{address.line1}, {address.city}, {address.state} {address.zip}</dd>
                    <dt>Phone</dt><dd>{tax.phone || 'Not given'}</dd>
                    <dt>License photo</dt><dd>{person.ids.length ? person.ids.map(d => papers.canOwn ? <a key={d.id} href={'/api/affiliates/vault?id=' + d.id} target="_blank" rel="noopener">Open {d.side} </a> : <span key={d.id}>{d.side} on file </span>) : 'Not added yet.'}</dd>
                </dl>
                <p>Check that the name on the tax form matches the license. Opening the full number or a photo is recorded.</p>
                <form className="store-form" onSubmit={posted(at, PAPERWORK, v => ({ action: 'taxReview', owner: member.owner, status: v.status, note: v.note || '' }), () => setPanel(null))}>
                    <label className="field">Result<select name="status" defaultValue="verified"><option value="verified">It matches. Mark it checked.</option><option value="rejected">Ask them for a correction</option></select></label>
                    <Field label="What to correct (they see this)" name="note" required={false}/>
                    <div className={styles.actions}><button className="button button-dark" disabled={busy}>Save</button><button type="button" className="text-button" onClick={() => setPanel(null)}>Not now</button></div>
                </form>
            </div>}

            {shown === 'approve' && member && offer && <div className={styles.panel}>
                <p>Approve {member.name}? Code <strong className={styles.code}>{offer.code}</strong> starts earning {percentText(offer.commission_bps)}% on orders placed from now on, and their share link starts working. Earlier orders are not counted.</p>
                <div className={styles.actions}>
                    <button type="button" className="button button-dark" disabled={busy} onClick={() => void run(at, PROGRAM, { action: 'review', owner: member.owner, status: 'approved', expectedUpdated: member.updated, code: offer.code, note: 'Approved: packet signed and W-9 checked.' }, () => setPanel(null))}>{busy ? 'Approving…' : 'Approve ' + member.name}</button>
                    <button type="button" className="text-button" onClick={() => setPanel(null)}>Not now</button>
                </div>
            </div>}

            {shown === 'more' && <div className={styles.panel}>
                {signature && <p>Signed by {signature.typed_name} on {when(signature.signed)} · <a href={'/api/affiliates/vault?packet=' + signature.id} target="_blank" rel="noopener">Open the signed packet</a></p>}
                {member && tax && <p>Tax form: {tax.status === 'verified' ? 'checked' : tax.status === 'rejected' ? 'correction requested' : 'waiting for your check'} · {tax.tin_type.toUpperCase()} ending {tax.tin_last4} {stage.action !== 'tax' && <button type="button" className="text-button" onClick={() => toggle(at, 'tax')}>Open it</button>}</p>}
                {member?.review_note && <p className={styles.meta}>Last decision: {member.review_note}</p>}
                <div className={styles.actions}>
                    {owner && member?.status !== 'rejected' && <button type="button" className="text-button" disabled={busy} onClick={() => begin(person)}>{person.terms ? 'Change terms' : 'Set terms'}</button>}
                    {invite && ready.mail && ready.open && stage.action !== 'email' && <button type="button" className="text-button" disabled={busy} onClick={() => toggle(at, 'email')}>{person.invitation?.email_status === 'accepted' ? 'Email it again' : 'Email the invitation'}</button>}
                    {invite && stage.action !== 'copy' && <button type="button" className="text-button" disabled={busy} onClick={() => void copy(invite.text, at)}>Copy invitation</button>}
                    {owner && !member && person.invitation?.active ? <button type="button" className="text-button" disabled={busy} onClick={() => remove(person)}>Remove</button> : null}
                </div>
                {member?.status === 'approved' && <details><summary>Record an in-person sale</summary>
                    <form className="store-form" onSubmit={posted(at, PAPERWORK, v => ({ action: 'manualSale', owner: member.owner, soldOn: v.soldOn, basisCents: Math.round(Number(v.amount) * 100), note: v.note }))}>
                        <div className="form-row"><Field label="Date" name="soldOn" type="date" defaultValue={today()}/><label className="field">Sale after discount (USD, no tax or shipping)<input name="amount" type="number" required min={0.01} step={0.01}/></label></div>
                        <Field label="What was sold or receipt number" name="note"/><button className="button button-dark" disabled={busy}>Credit this sale</button>
                    </form></details>}
                {member?.status === 'approved' && papers.canOwn && <details><summary>Record a payout</summary>
                    <form className="store-form" onSubmit={posted(at, PAPERWORK, v => ({ action: 'payout', owner: member.owner, amountCents: Math.round(Number(v.amount) * 100), paidOn: v.paidOn, method: v.method, reference: v.reference || '', note: v.note || '' }))}>
                        <p>Record money you already sent. A payout cannot be saved until this partner’s tax form is checked. Use a negative amount to correct an earlier entry.</p>
                        <div className="form-row"><label className="field">Amount paid (USD)<input name="amount" type="number" required step={0.01}/></label><Field label="Date paid" name="paidOn" type="date" defaultValue={today()}/></div>
                        <div className="form-row"><Field label="Method" name="method" defaultValue={offer?.payout_methods || ''}/><Field label="Check number or transfer reference" name="reference" required={false}/></div>
                        <Field label="Note" name="note" required={false}/><button className="button button-dark" disabled={busy}>Record payout</button>
                    </form></details>}
                {member && <details><summary>{member.status === 'approved' ? 'Suspend this partner' : member.status === 'pending' ? 'Turn this person down' : 'Change this decision'}</summary>
                    <form className="store-form" onSubmit={posted(at, PROGRAM, v => ({ action: 'review', owner: member.owner, status: v.status, expectedUpdated: member.updated, code: offer?.code || member.code || undefined, note: v.note }), () => setPanel(null))}>
                        <label className="field">Decision<select name="status" defaultValue={member.status === 'approved' ? 'suspended' : member.status === 'pending' ? 'rejected' : 'approved'}><option value="approved">Approve</option><option value="suspended">Suspend</option><option value="rejected">Do not approve</option></select></label>
                        <Field label="Reason (only staff see this)" name="note"/><button className="button button-dark" disabled={busy}>Save decision</button>
                    </form></details>}
            </div>}
            {said(at)}
        </article>;
    }

    // ---- Pay and taxes ------------------------------------------------------------------------
    const earning = everyone.filter(p => p.member && (p.member.status === 'approved' || p.payouts.length));
    const balance = (person: Person) => program.earnings.filter(e => e.owner === person.member!.owner && e.state === 'eligible').reduce((t, e) => t + e.commissionCents, 0)
        + person.sales.reduce((t, s) => t + s.commission_cents, 0) - person.payouts.reduce((t, x) => t + x.amount_cents, 0);
    const reportRow = (person: Person) => report?.rows.find(r => r.owner === person.member!.owner);

    return <section className={'affiliate-program ' + styles.page}>
        <h2>Partners</h2>

        <div className={styles.ready} role="group" aria-labelledby="partners-ready">
            <h3 id="partners-ready">Is the program ready for someone to sign?</h3>
            <ul>
                <li data-ok={Boolean(agreement)}>{agreement ? 'Agreement published (' + agreement.company + ')' : 'No agreement published. Nobody can sign up without one.'}</li>
                <li data-ok={program.open}>{program.open ? 'Sign-ups open, invitation only' : 'Sign-ups are paused. An invited person cannot sign up.'}</li>
                <li data-ok={ready.mail}>{ready.mail ? 'Invitation email set up' : 'Invitation email is not set up. Copy each invitation and send it yourself.'}</li>
                <li data-ok={papers.vaultReady}>{papers.vaultReady ? 'Tax number storage locked and working' : 'Secure storage is not set up. Partners cannot enter a tax number or license photo.'}</li>
                <li data-ok={Boolean(papers.talkingPoints)} className={styles.wide}>{papers.talkingPoints ? '“What you can say” page approved (version ' + papers.talkingPoints.version + ')'
                    : <>The “What you can say” page is not approved. Nobody can sign until it is.{owner && <> <button type="button" className="text-button" onClick={openDocuments}>Read and approve</button></>}</>}</li>
            </ul>
            {owner && (!agreement || !program.open) && <button type="button" className="text-button" onClick={openDocuments}>Open program documents</button>}
        </div>

        {owner && <>
            <h3 id="partner-form-title">{editing ? (draft.name.trim() ? 'Terms for ' + draft.name.trim() : 'Set terms for ' + draft.email) : 'Add a partner'}</h3>
            <form ref={formRef} className={'store-form ' + styles.form} onSubmit={saveTerms} aria-labelledby="partner-form-title">
                <div className={styles.fields}>
                    <label className="field">Email
                        <input name="email" type="email" required maxLength={254} autoComplete="off" value={draft.email} readOnly={Boolean(editing)} aria-readonly={Boolean(editing)} placeholder="lupe@example.com" onChange={e => set({ email: e.target.value })}/>
                    </label>
                    <label className="field">Name
                        <input name="name" required maxLength={80} autoComplete="off" value={draft.name} readOnly={Boolean(editingMember)} placeholder="Lupe" onChange={e => set({ name: e.target.value })}/>
                    </label>
                    <label className="field">Customers get (% off)
                        <input name="discount" type="number" inputMode="numeric" required min={1} max={MAX_DISCOUNT_PERCENT} step={1} value={draft.discount} placeholder="10" onChange={e => set({ discount: e.target.value })}/>
                    </label>
                    <label className="field">Partner earns (%)
                        <input name="commission" type="number" inputMode="decimal" required min={0} max={100} step={0.01} value={draft.commission} placeholder="15" onChange={e => set({ commission: e.target.value })}/>
                    </label>
                    <label className="field">Their code
                        <input name="code" required maxLength={40} spellCheck={false} autoComplete="off" autoCapitalize="characters" className={styles.code} value={draft.code} placeholder="LUPE10"
                            onChange={e => { setOwnCode(true); set({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') }); }}
                            onBlur={e => { if (!e.target.value.trim()) { setOwnCode(false); set({ code: partnerCode(draft.name, Number(draft.discount)) }); } }}/>
                    </label>
                </div>
                <p className={styles.summary} aria-live="polite">{complete
                    ? <><strong className={styles.code}>{code}</strong> gives {draft.name.trim()}’s customers {discount}% off. {draft.name.trim()} earns {percentText(commissionBps(commission))}% of each sale, figured after the discount.</>
                    : 'The code writes itself from the name and the discount: Lupe at 10% off is LUPE10. You can type a different one.'}</p>
                {complete && discount + commission >= 50 && <p className="notice">Together the discount and the commission come to {discount + commission}% of each sale. Check both numbers before saving.</p>}
                <details className={styles.terms}>
                    <summary>Payment terms: {draft.hold || '0'}-day hold, paid by {draft.methods || 'check or ACH'}, code works {channelsText([draft.online ? 'online' : '', draft.inPerson ? 'in_person' : ''])}</summary>
                    <div className="form-row">
                        <label className="field">Hold after payment (days)<input name="hold" type="number" inputMode="numeric" required min={0} max={365} step={1} value={draft.hold} onChange={e => set({ hold: e.target.value })}/></label>
                        <label className="field">Paid by (no bank details here)<input name="methods" required minLength={2} maxLength={300} value={draft.methods} onChange={e => set({ methods: e.target.value })}/></label>
                    </div>
                    <fieldset className={'field ' + styles.channels}><legend>Code works</legend>
                        <label><input type="checkbox" checked={draft.online} onChange={e => set({ online: e.target.checked })}/> Online</label>
                        <label><input type="checkbox" checked={draft.inPerson} onChange={e => set({ inPerson: e.target.checked })}/> In person</label>
                    </fieldset>
                </details>
                <p>{editingMember ? 'Saving creates the code at checkout and gives ' + editingMember.name + ' these terms to sign.'
                    : ready.mail && ready.open ? 'Saving creates the code at checkout and opens the invitation email for you to read before it sends.'
                    : 'Saving creates the code at checkout. Then copy the invitation from their row.'}</p>
                <div className={styles.actions}>
                    <button className="button button-dark" disabled={busy || !agreement}>{busy ? 'Saving…' : editingMember ? 'Save terms' : ready.mail && ready.open ? 'Save and preview the email' : 'Save'}</button>
                    {editing && <button type="button" className="text-button" disabled={busy} onClick={() => begin(null)}>Cancel</button>}
                </div>
            </form>
            {said('form')}
        </>}

        <h3>Who is in the program</h3>
        {!everyone.length ? <p>Nobody has been added yet.</p> : <div className={styles.scroll}><table className={styles.chart}>
            <thead><tr><th>Partner</th><th>Code</th><th>Customers get</th><th>Partner earns</th>{STEPS.map(step => <th key={step} className={styles.tick}>{step}</th>)}<th>Waiting on</th></tr></thead>
            <tbody>{active.map(person => { const stage = stageOf(person, ready); return <tr key={person.key}>
                <td>{person.name ? <>{person.name}<br/><span className={styles.meta}>{person.email}</span></> : person.email}</td>
                <td className={styles.code}>{person.terms?.code || '—'}</td>
                <td>{person.terms ? person.terms.discountPercent + '% off' : '—'}</td>
                <td>{person.terms ? percentText(person.terms.commissionBps) + '%' : '—'}</td>
                {STEPS.map((step, index) => <td key={step} className={styles.tick} data-done={stage.done[index]}>{stage.done[index] ? '✓' : '·'}<span className={styles.hidden}>{stage.done[index] ? ' done' : ' not yet'}</span></td>)}
                <td>{person.member?.status === 'approved' ? 'Nobody. Earning.' : stage.mine ? <strong>You: {stage.button.toLowerCase()}</strong> : 'Them'}</td>
            </tr>; })}</tbody></table></div>}

        <h3>What to do next</h3>
        <div className={styles.people}>{active.map(row)}</div>
        {closed.length > 0 && <details><summary>Removed and turned down ({closed.length})</summary><div className={styles.people}>{closed.map(row)}</div></details>}

        <h3>Pay and taxes</h3>
        {!earning.length ? <p>Nobody is earning yet. Approved partners appear here with what they are owed.</p> : <div className={styles.scroll}><table>
            <thead><tr><th>Partner</th><th>Tax form (W-9)</th><th>Ready to pay</th><th>Paid in {report?.year}</th><th>1099 for {report?.year}</th></tr></thead>
            <tbody>{earning.map(person => { const r = reportRow(person); return <tr key={person.key}>
                <td>{person.name}</td>
                <td>{person.tax ? person.tax.status === 'verified' ? 'Checked · ' + person.tax.tin_type.toUpperCase() + ' ending ' + person.tax.tin_last4 : person.tax.status === 'rejected' ? 'Correction requested' : 'Waiting for your check' : 'Missing'}</td>
                <td>{money(Math.max(0, balance(person)))}</td>
                <td>{money(r?.total || 0)}</td>
                <td>{r?.reportable ? 'Yes, file one' : 'Not needed yet'}{r?.warnings.length ? ' · ' + r.warnings.join('; ') : ''}</td>
            </tr>; })}</tbody></table></div>}
        <ul className={styles.rules}>
            <li>A payout cannot be recorded until that partner’s tax form is checked.</li>
            <li>Each partner fills in the W-9 once, when they sign up. It covers this year, next year and every year after, until their name, tax number or address changes.</li>
            {report && <li>Anyone paid {money(report.thresholdCents).replace('.00', '')} or more in {report.year} gets a 1099-NEC ({report.year >= 2026 ? 'the amount rose from $600 for 2026 payments' : 'the amount before the 2026 change'}). It is due to them and to the IRS by January 31. Confirm with your accountant.</li>}
            <li>“Ready to pay” is online orders past their hold plus in-person credits, less payouts recorded. Check for refunds before you pay.</li>
        </ul>
        <div className={styles.actions}>
            <label className={'field ' + styles.year}>Tax year<select value={report?.year} onChange={e => void loadYear(Number(e.target.value))}>{years.map(y => <option key={y}>{y}</option>)}</select></label>
            {papers.canOwn && report && report.rows.length > 0 && <a className="button button-dark" href={'/api/affiliates/vault?export1099=' + report.year}>Download the {report.year} 1099 file for your accountant</a>}
        </div>
        {papers.canOwn && report && report.rows.length > 0 && <p className={styles.meta}>The file holds full tax numbers. Keep it private. Each download is recorded.</p>}
        {said('taxes')}
        <details><summary>Every order with a partner code ({program.earnings.length})</summary>
            <p>Shipping, tax, a partner’s own orders and orders placed before approval are left out. Refunded or uncertain payments are left out. The hold runs from the first recorded payment.</p>
            {!program.earnings.length ? <p>No orders have used a partner code yet.</p> : <div className={styles.scroll}><table><thead><tr><th>Order</th><th>Code</th><th>Products</th><th>Commission</th><th>Status</th><th>Refund or dispute</th></tr></thead>
                <tbody>{program.earnings.map(e => <tr key={e.orderId}><td>{e.orderId.slice(0, 8)}</td><td>{e.code}</td><td>{money(e.basisCents)}</td><td>{money(e.commissionCents)}</td><td>{e.state === 'eligible' ? 'Ready to pay' : e.state === 'held' ? 'On hold' : 'Left out'}</td>
                    <td><details><summary>Change</summary><form className="store-form" onSubmit={posted('taxes', PROGRAM, v => ({ action: 'commission', orderId: e.orderId, state: v.state, netCents: Math.round(Number(v.net) * 100), reason: v.reason }))}>
                        <label className="field">Decision<select name="state"><option value="held">Hold during a dispute</option><option value="excluded">Leave out after a refund or lost dispute</option><option value="released">Release the hold</option></select></label>
                        <label className="field">Products remaining (USD)<input name="net" required type="number" min="0" max={e.originalBasisCents / 100} step="0.01" defaultValue={e.basisCents / 100}/></label>
                        <Field label="Reason (only staff see this)" name="reason"/><button className="button button-dark" disabled={busy}>Save</button></form></details></td></tr>)}</tbody></table></div>}
        </details>

        <details ref={documentsRef} open={documentsOpen} onToggle={e => setDocumentsOpen(e.currentTarget.open)}><summary>Program documents and sign-ups</summary>
            {said('documents')}
            <p>Sign-ups are <strong>{program.open ? 'open' : 'paused'}</strong>. Only people you add above can sign up.
                {owner && <> <button type="button" className="text-button" disabled={busy || !agreement} onClick={() => void run('documents', PROGRAM, { action: 'open', open: !program.open })}>{program.open ? 'Pause sign-ups' : 'Open sign-ups'}</button></>}</p>

            <h4>“What you can say” page{papers.talkingPoints ? ' · version ' + papers.talkingPoints.version + ' approved' : ' · not approved yet'}</h4>
            {papers.canOwn ? <form className="store-form" onSubmit={posted('documents', PAPERWORK, v => ({ action: 'talkingPoints', version: v.version, title: v.title, body: v.body, confirmed: v.confirmed === 'on' }))}>
                <p>Every partner signs this one page with their terms. {'{CODE}'} and {'{DISCOUNT}'} are filled in with each partner’s own code and percent. Edit it here if you want changes, then approve. Each version is kept, and a signed packet keeps the version that was signed.</p>
                <Field label="Version (new each time)" name="version" defaultValue={papers.talkingPoints ? '' : points.version}/><Field label="Title" name="title" defaultValue={points.title}/>
                <label className="field">The page<textarea name="body" required minLength={200} maxLength={8000} rows={18} defaultValue={points.body}/></label>
                <label><input type="checkbox" name="confirmed" required/> I have read this and approve it for partners.</label>
                <button className="button button-dark" disabled={busy}>Approve this page</button>
            </form> : <div className={styles.message}>{points.body}</div>}

            <h4>Agreement</h4>
            {agreement ? <><p>{agreement.title} · version {agreement.version} · {agreement.company} · contact {agreement.contact}</p>
                <p>Minimum payout {money(agreement.minimum_payout_cents)} · {agreement.payout_schedule}. Each partner’s rate, hold and payment method are their own terms.</p>
                <details><summary>Read the agreement</summary><div className={styles.message} tabIndex={0}>{agreement.body}</div></details></>
                : <p>No agreement has been published.</p>}
            {owner && <details><summary>Publish a new agreement version</summary>
                <form className="store-form" onSubmit={posted('documents', PROGRAM, v => ({ action: 'publish', version: v.version, title: v.title, body: v.body, commissionBps: 0, holdDays: 0, minimumPayoutCents: 50000, company: v.company, contact: v.contact, payoutSchedule: v.payoutSchedule, payoutMethods: 'Specified in your individual schedule', confirmed: v.confirmed === 'on' }))}>
                    <p>Each version is permanent. Publishing pauses sign-ups, and partners must accept the new version before new orders earn. Earlier orders keep their terms.</p>
                    <Field label="Version (new each time)" name="version" defaultValue={program.agreementDocument?.version || ''}/><Field label="Agreement title" name="title" defaultValue={program.agreementDocument?.title || ''}/>
                    <Field label="Contracting company legal name" name="company" defaultValue="BM Trade LLC"/><Field label="Program contact email" name="contact" type="email"/><Field label="Payment schedule" name="payoutSchedule" defaultValue="Every 30 days"/>
                    <label className="field">Agreement text<textarea name="body" defaultValue={program.agreementDocument?.body || ''} required minLength={100} maxLength={24000} rows={12}/></label>
                    <p>Minimum payout: $500.</p>
                    <label><input name="confirmed" type="checkbox" required/> I confirm these are the approved program terms, ready to publish.</label>
                    <button className="button button-dark" disabled={busy}>Publish agreement version</button>
                </form></details>}
        </details>

        <details><summary>History of every change</summary>
            {!program.events?.length ? <p>Nothing recorded yet.</p> : program.events.map(e => <p key={e.id} className={styles.meta}>{when(e.created)} · {e.action}</p>)}
        </details>
    </section>;
}
