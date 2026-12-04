'use client';
import { fulfillmentBlock } from '@/lib/fulfillment-eligibility';
import { canPlanPreorder, savedPreorderPlan } from '@/lib/preorder-plan';
import { preorderAwaitingRelease } from '@/lib/fulfillment';
// Admin Orders tab: status tabs with counts, one search box, a compact table with one next step
// per order, and the full order in a side panel. Paging and search run on the server.
import { FormEvent, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { issueTypes, issueLabel } from '@/lib/request-issues';
import { winBackTemplates } from '@/lib/win-back';
import { orderMessageLabel, type OrderMessageLog } from '@/lib/order-messages';
import { api, report } from './provider';
import { Field } from './primitives';
import { money } from '@/lib/catalog';
import { awaitingLabelApproval, carrierWords, stalledLabel, stuckInTransit, unreadableParcel, orderPaymentStatus, orderShipmentStatus, orderAttentionReason, paymentVerificationFailed } from '@/lib/fulfillment';
import { shipDue } from '@/lib/ship-cutoff';
import { queueTabs, tabForOrder, requestedTab, canArchive, isArchived, dismissibleReview, flagDismissed, closedReason, type QueueResult, type QueueRow, type QueueTab } from '@/lib/order-queue';
import { CarrierConnection } from './fulfillment-admin';
import { ShippingLabel, post as shippingPost } from './shipping-admin';
import { OrderDetails } from './order-admin';
import { LabelCell, CustomerOrders } from './customer-orders';
import { OrderTracking } from './order-tracking';
import { OrderResolution } from './order-resolution';
import { paymentLine, paymentAdvice, savedPaymentCheck } from '@/lib/payment-check';
import styles from './orders-admin.module.css';

type Props = {
    reloadToken: number;
    viewRequest?: { tab: string; revision: number };
    checkoutRecovery: any;
    allowed: (permission: string) => boolean;
    busy: boolean;
    formGeneration: number;
    change: (action: string, body: any, onSaved?: (result: any) => void) => Promise<void>;
    submit: (e: FormEvent<HTMLFormElement>, action: string, transform: (d: any) => any, draftKey: string) => Promise<void>;
    markDraft: (key: string) => void;
    reload: () => void;
    /** Opens (or reuses) a reply-desk conversation with this order's customer. Never sends by itself. */
    onEmailCustomer?: (order: QueueRow) => void;
    /** Puts the order on hold for a problem and opens the customer email. Nothing is sent by itself. */
    onReportProblem?: (order: QueueRow, problem: { issue: string; note: string }) => Promise<void>;
    onClearHold?: (order: QueueRow) => Promise<void>;
    /** Unpaid checkouts: put the chosen win-back email in the reply desk as a draft. Never sends by itself. */
    onWinBack?: (order: QueueRow, template: string) => void;
};

const orderNumber = (id: string) => '#' + id.slice(0, 8).toUpperCase();
const units = (o: QueueRow) => (Array.isArray(o.data?.items) ? o.data.items : []).reduce((n: number, i: any) => n + (Number(i?.quantity) || 0), 0);
const place = (o: QueueRow) => [o.data?.address?.city, o.data?.address?.state].filter(Boolean).join(', ');
const shortTime = (at: number) => new Date(at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
/** What the carrier last said in plain words, and when it said it. Empty until a label exists. */
function carrierLine(o: QueueRow) {
    const s = o.data?.shipment;
    if (!s?.status) return '';
    const words = carrierWords[s.status] || String(s.status).replaceAll('_', ' ');
    if (stuckInTransit(o)) return 'No carrier update since ' + shortTime(s.checkedAt);
    if (s.status === 'unknown' || s.status === 'pre_transit') {
        // A parcel the carrier will not return tracking for is not the same as one it has not
        // scanned, and sending staff to look for the box is the wrong instruction.
        if (unreadableParcel(o)) return 'Carrier will not return tracking · check the label in EasyPost';
        const handoff = Number.isFinite(o.data?.handoff?.at) ? 'Dropped off ' + shortTime(o.data.handoff.at) : stalledLabel(o) ? 'No handoff recorded' : '';
        return [stalledLabel(o) ? 'Not scanned 24h+' : words, handoff].filter(Boolean).join(' · ');
    }
    return words + (Number.isFinite(s.checkedAt) ? ' · ' + shortTime(s.checkedAt) : '');
}
/** The line under the status: what the carrier said, why an order closed, and when it was archived.
 *  Insurance and signature are not repeated here; the Label column beside it already carries them. */
function statusLine(o: QueueRow) {
    const archived = isArchived(o) ? 'Archived ' + new Date(o.data.archivedAt).toLocaleDateString([], { dateStyle: 'medium' }) : '';
    const why = o.bucket === 'closed' ? closedReason(o) || 'Cancelled' : '';
    // Says so when a flag was accepted, so a returning or unscanned parcel sitting under Shipped is
    // never a mystery: the carrier words beside it are still the carrier's own.
    const dismissed = flagDismissed(o) ? 'Flag dismissed ' + shortTime(Number(o.data.dismissed.at)) + ' by ' + String(o.data.dismissed.by || 'staff') : '';
    return [o.data?.shipment?.status ? carrierLine(o) : '', why, dismissed, archived].filter(Boolean).join(' · ');
}

const money2 = (c: number | null) => c === null ? '' : money(c);
/** Every card attempt on this order as Authorize.net reported it, what to do, and the owner's or manager's Approve/Decline. */
function PaymentPanel({ order, decides, busy, change }: { order: QueueRow; decides: boolean; busy: boolean; change: Props['change'] }) {
    const check = savedPaymentCheck(order.data?.paymentCheck);
    if (!check) return null;
    const canDecide = decides && !['paid', 'labeling', 'shipped', 'delivered'].includes(order.status);
    const decide = (transId: string, decision: 'approve' | 'decline') => {
        const ask = typeof window === 'undefined' ? undefined : window.confirm;
        const question = decision === 'approve'
            ? 'Approve this payment? Authorize.net collects ' + money(Number(order.total) || 0) + ' from the customer\'s card and the order moves to Pack & ship.'
            : 'Decline this payment? The customer is not charged and the hold on their card is released. The order stays unpaid.';
        if (ask && !ask(question)) return;
        void change('payment-hold', { id: order.id, transId, decision }, r => toast.success(r?.message || 'Done.'));
    };
    return <div className={styles.messageLog}>
        <h3>Payment at Authorize.net</h3>
        <p>{['paid', 'labeling', 'shipped', 'delivered'].includes(order.status) ? 'Saved provider evidence. Check payment again to verify the current amount and collection status before fulfilling.' : paymentAdvice(check)}</p>
        {check.attempts.length ? <ul>{check.attempts.map(a => <li key={a.transId}>
            <span><strong>{a.words}</strong>{a.amountCents !== null ? ' · ' + money2(a.amountCents) : ''}</span>
            <span className={styles.sub}>{[a.card, a.submittedAt ? new Date(a.submittedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '', 'Transaction ' + a.transId].filter(Boolean).join(' · ')}</span>
            {a.filters.length > 0 && <span className={styles.sub}>Flagged by: {a.filters.map(f => f.name + (f.action ? ' (' + f.action + ')' : '')).join(', ')}</span>}
            {(a.avs || a.cvv) && <span className={styles.sub}>{[a.avs, a.cvv].filter(Boolean).join(' · ')}</span>}
            {a.reason && <span className={styles.sub}>Bank: {a.reason}</span>}
            {a.kind === 'held' && canDecide && <span className={styles.nextGroup}>
                <button type="button" className="button button-dark" disabled={busy} onClick={() => decide(a.transId, 'approve')}>Approve payment</button>
                <button type="button" className="text-button" disabled={busy} onClick={() => decide(a.transId, 'decline')}>Decline</button>
            </span>}
            {a.kind === 'held' && !canDecide && <span className={styles.sub}>Only an owner or manager can approve or decline a held payment.</span>}
        </li>)}</ul> : null}
        <p className={styles.sub}>Checked {new Date(check.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}. Press Check payment for the latest.</p>
    </div>;
}

/** A bought label not yet handed over can be marked dropped off straight from the queue. */
export const canMarkDroppedOff = (o: QueueRow, allowed: (permission: string) => boolean) =>
    allowed('orders:fulfill') && !fulfillmentBlock(o) && o.bucket === 'label' && ['paid', 'shipped'].includes(o.status) && !o.data?.handoff;

/**
 * Records that the parcel left the building. Changes no status and emails nobody: the order moves to
 * Shipped only when the carrier scans it, so the queue never claims a shipment the carrier has not seen.
 */
export function DroppedOff({ order, busy, change }: { order: QueueRow; busy: boolean; change: (action: string, body: any, onSaved?: (result: any) => void) => Promise<void> }) {
    const number = orderNumber(order.id);
    function click() {
        const ask = typeof window === 'undefined' ? undefined : window.confirm;
        if (ask && !ask('Mark ' + number + ' as dropped off with the carrier? The customer is not emailed. It moves to Track parcels; carrier acceptance stays unconfirmed until a scan.')) return;
        void change('order-handoff', { orderId: order.id }, r => toast.success(r?.message || number + ' marked dropped off.'));
    }
    return <button type="button" className="text-button" disabled={busy} onClick={click}>Dropped off</button>;
}

/** Sent as a body, never a query string: the search term is a customer's own contact details. */
function query(params: Record<string, string | number>) {
    const body = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v !== undefined).map(([k, v]) => [k, String(v)]));
    return api('admin-orders', body) as Promise<QueueResult>;
}

/** Every message sent to this customer, newest first (owner, Oct 15 2026). */
const messagesOf = (o: QueueRow): OrderMessageLog => (o as QueueRow & { messages?: OrderMessageLog }).messages || { count: 0, last: null, items: [] };
const sentAt = (at: number) => new Date(at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
function MessagedCell({ order }: { order: QueueRow }) {
    const log = messagesOf(order);
    if (!log.last) return <span className={styles.notMessaged}>No contact recorded</span>;
    const all = log.items.map(m => orderMessageLabel[m.kind] + ' · ' + sentAt(m.at)).join('\n');
    return <span title={all}>{orderMessageLabel[log.last.kind]}<span className={styles.sub}>{sentAt(log.last.at)}{log.count > 1 ? ' · ' + log.count + ' recorded' : ''}</span></span>;
}
export function OrdersAdmin({ reloadToken, viewRequest, checkoutRecovery, allowed, busy, formGeneration, change, submit, markDraft, reload, onEmailCustomer, onReportProblem, onClearHold, onWinBack }: Props) {
    const [problem, setProblem] = useState<{ issue: string; note: string }>({ issue: 'out_of_stock', note: '' });
    const [tab, setTab] = useState<QueueTab>(requestedTab(viewRequest?.tab));
    const [input, setInput] = useState('');
    const [q, setQ] = useState('');
    const [result, setResult] = useState<QueueResult | null>(null);
    const [rows, setRows] = useState<QueueRow[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<{ key: string; message: string } | null>(null);
    const [selected, setSelected] = useState<QueueRow | null>(null);
    const [loadedKey, setLoadedKey] = useState<string | null>(null);
    const sequence = useRef(0);
    const viewKey = JSON.stringify([tab, input.trim(), reloadToken]);
    const activeView = useRef(viewKey);
    const [releaseNotes, setReleaseNotes] = useState<Record<string, string>>({});
    const [preorderPlans, setPreorderPlans] = useState<Record<string, { dispatchDate: string; note: string; expectedVersion: string }>>({});
    useEffect(() => { setReleaseNotes({}); setPreorderPlans({}); }, [formGeneration]);
    const selectedPlan = selected ? preorderPlans[selected.id] || { expectedVersion: selected.version || '', dispatchDate: savedPreorderPlan(selected.data?.preorderPlan)?.dispatchDate || '', note: savedPreorderPlan(selected.data?.preorderPlan)?.note || '' } : { dispatchDate: '', note: '', expectedVersion: '' };
    const editPreorderPlan = (field: 'dispatchDate' | 'note', value: string) => {
        if (!selected) return;
        setPreorderPlans(previous => ({ ...previous, [selected.id]: { ...selectedPlan, [field]: value } }));
        markDraft('preorder-plan:' + selected.id);
    };
    activeView.current = viewKey;
    // A changed tab/search must never relabel the previous view's actionable rows.
    const viewReady = Boolean(result && loadedKey === viewKey && input.trim() === q);
    const viewError = error?.key === viewKey ? error.message : '';
    const visibleRows = viewReady ? rows : [];

    useEffect(() => { if (viewRequest) { setTab(requestedTab(viewRequest.tab)); setInput(''); setQ(''); } }, [viewRequest?.revision]);

    // Search waits for a short pause in typing.
    useEffect(() => { const t = setTimeout(() => setQ(input.trim()), 250); return () => clearTimeout(t); }, [input]);

    async function fetchPage(offset: number) {
        const key = JSON.stringify([tab, q, reloadToken]);
        if (key !== activeView.current) return;
        const request = ++sequence.current;
        setLoading(true); setError(null);
        try {
            const page = await query({ tab, q, offset });
            if (request !== sequence.current || key !== activeView.current) return;
            setResult(page);
            setLoadedKey(key);
            setRows(previous => offset ? [...previous, ...page.orders] : page.orders);
        } catch {
            if (request === sequence.current && key === activeView.current) setError({ key, message: 'Orders could not load. Retry, or refresh administration.' });
        } finally {
            if (request === sequence.current && key === activeView.current) setLoading(false);
        }
    }
    useEffect(() => { void fetchPage(0); }, [tab, q, reloadToken]);

    // Customer workspace links use the full ID, independently of the current page or work queue.
    useEffect(() => {
        if (typeof window === 'undefined' || !window.location?.href) return;
        const id = new URL(window.location.href).searchParams.get('order');
        if (!id || !/^[a-f0-9-]{36}$/i.test(id)) return;
        let live = true;
        query({ id }).then(page => { if (live) { if (page.orders[0]) setSelected(page.orders[0]); else toast.error('This order could not be found.'); } }).catch(() => { if (live) toast.error('The linked order could not load. Search its order number or refresh.'); });
        return () => { live = false; };
    }, []);

    // Keep the open panel current after an action, even when the order moves to another tab.
    useEffect(() => {
        if (!selected) return;
        let live = true;
        query({ id: selected.id }).then(page => { if (live && page.orders[0]) setSelected(current => current?.id === selected.id ? page.orders[0] : current); }).catch(() => undefined);
        return () => { live = false; };
    }, [reloadToken]);

    const reconcile = (o: QueueRow) => change('reconcile', { id: o.id }, d => toast.info(d.message || d.status));
    const canReconcile = (o: QueueRow) => allowed('orders:reconcile') && !o.data?.internalTest && !['refunded', 'cancelled', 'canceled', 'failed'].includes(o.status);
    /** Unpaid checkouts only. The server asks Authorize.net first and refuses if any money exists or is held. */
    const canCancelUnpaid = (o: QueueRow) => allowed('orders:reconcile') && ['creating', 'awaiting_payment', 'pending'].includes(o.status);
    const cancelUnpaid = (o: QueueRow) => {
        const ask = typeof window === 'undefined' ? undefined : window.confirm;
        if (ask && !ask('Cancel unpaid order ' + orderNumber(o.id) + '? Authorize.net is checked first: it is cancelled only if no payment exists or is held. Its stock goes back on sale and the customer can start a new order. The customer is not emailed.')) return;
        void change('order-cancel-unpaid', { id: o.id }, r => { toast.success(r?.message || orderNumber(o.id) + ' cancelled.'); setSelected(null); });
    };

    function nextStep(o: QueueRow) {
        const s = o.data?.shipment;
        if (paymentVerificationFailed(o)) return mainStep(o, s);
        if (o.data?.hold) return <span className={styles.nextGroup}>
            <span className={styles.holdTag}>On hold: {issueLabel(o.data.hold.issue)}</span>
            {onEmailCustomer && o.data?.email && <button type="button" className="text-button" disabled={busy} onClick={() => onEmailCustomer(o)}>Open customer history &amp; reply</button>}
        </span>;
        const step = mainStep(o, s);
        return <span className={styles.nextGroup}>{step}</span>;
    }
    /**
     * Accepts a carrier flag nobody can clear by hand: not scanned, no update in four days, or a
     * carrier problem. The order leaves Needs review and the daily parcel email. Nothing about the
     * order changes, and a different carrier status brings the flag back on its own.
     */
    function dismissButton(o: QueueRow) {
        if (!allowed('orders:fulfill')) return null;
        const number = orderNumber(o.id);
        const send = (b: Record<string, unknown>, done: string) => {
            shippingPost({ id: o.id, ...b }).then(r => { toast.success(r?.message || done); reload(); }).catch(e => toast.error(e instanceof Error ? e.message : 'Request failed.'));
        };
        if (flagDismissed(o)) return <button type="button" className="text-button" disabled={busy} onClick={() => send({ undoDismiss: true }, number + ' is back in Needs attention.')}>Undo dismiss</button>;
        if (!dismissibleReview(o)) return null;
        function click() {
            const ask = typeof window === 'undefined' ? undefined : window.confirm;
            if (ask && !ask('Dismiss the carrier flag on ' + number + '? It moves to Track parcels and stops appearing in the daily parcel email. The carrier issue remains visible. The customer is not emailed, and nothing about the order changes. If the carrier later reports something different, the flag comes back.')) return;
            send({ dismiss: true }, number + ' dismissed.');
        }
        return <button type="button" className="text-button" disabled={busy} onClick={click}>Dismiss flag</button>;
    }
    /** Files a finished order away, or brings it back. Only for orders with nothing left to do. */
    function archiveButton(o: QueueRow) {
        if (!allowed('orders:fulfill')) return null;
        const number = orderNumber(o.id);
        if (isArchived(o)) return <button type="button" className="text-button" disabled={busy} onClick={() => void change('order-archive', { orderId: o.id, restore: true }, r => toast.success(r.message || number + ' restored.'))}>Restore</button>;
        if (!canArchive(o.bucket) || tabForOrder(o) === 'review' || tabForOrder(o) === 'backorder') return null;
        return <button type="button" className="text-button" disabled={busy} onClick={() => void change('order-archive', { orderId: o.id }, r => toast.success(r.message || number + ' archived.'))}>Archive</button>;
    }
    function mainStep(o: QueueRow, s: any) {
        if (paymentVerificationFailed(o)) return <button type="button" className="text-button" onClick={() => setSelected(o)}>Review payment</button>;
        const noCoa = (o as QueueRow & { coaMissing?: string[] }).coaMissing || [];
        if (noCoa.length && (o.bucket === 'to_ship' || o.bucket === 'label')) return <span className={styles.coaHold}>Can't ship: no COA for {noCoa.join(', ')}</span>;
        // Buying it is the approval, so the button stays right next to the price that needs approving.
        if (awaitingLabelApproval(o) && !fulfillmentBlock(o)) return <span className={styles.nextGroup}>
            <span className={styles.coaHold}>{money(Number(o.data?.labelApproval?.cents) || 0)} label · over your {money(Number(o.data?.labelApproval?.limitCents) || 0)} limit</span>
            {allowed('orders:fulfill') ? <ShippingLabel order={o} onDone={reload} compact/> : null}
        </span>;
        if (tabForOrder(o) === 'to_ship' && o.bucket === 'to_ship' && allowed('orders:fulfill')) return <ShippingLabel order={o} onDone={reload} compact/>;
        if (tabForOrder(o) === 'to_ship' && o.bucket === 'label' && s?.labelUrl) return <span className={styles.nextGroup}>
            <a className="text-button" href={'/api/admin/label?id=' + encodeURIComponent(o.id)} target="_blank" rel="noopener">Print label</a>
            {canMarkDroppedOff(o, allowed) && <DroppedOff order={o} busy={busy} change={change}/>}
        </span>;
        if ((tabForOrder(o) === 'shipped' || o.bucket === 'delivered') && (s?.tracking || s?.labelUrl)) return <a className="text-button" href={'/api/admin/parcel?id=' + encodeURIComponent(o.id)} target="_blank" rel="noopener">Track</a>;
        if ((o.bucket === 'unpaid' || o.bucket === 'review') && canReconcile(o)) return <span className={styles.nextGroup}>
            <button type="button" className="text-button" disabled={busy} onClick={() => reconcile(o)}>Check payment</button>
        </span>;
        return <button type="button" className="text-button" onClick={() => setSelected(o)}>View details</button>;
    }

    const counts = result?.counts;
    const current = queueTabs.find(t => t.id === tab)!;
    const recoveryJobs = (id: string) => (checkoutRecovery?.jobs || []).filter((j: any) => j.order_id === id);

    return <section className={styles.orders} aria-labelledby="orders-title">
        <div className={styles.heading}>
            <div><h2 id="orders-title">Orders</h2><p>Choose the work to do. Payment and shipment are shown separately on every order.</p>
                <div className={styles.sheetButtons}>
                    <a className="button button-dark" href="/api/admin/pick-list" target="_blank" rel="noopener">Print pick list</a>
                    {/* A download, not a tab: it returns a zip of one borderless 4x6 PDF per parcel,
                        in a folder named for today (owner, Nov 16 2026). */}
                    {allowed('orders:fulfill') && <a className="button button-gold" href="/api/admin/labels" download>Download waiting labels</a>}
                    <span>Each label batch includes a manifest listing skipped files and the next batch. Printing changes nothing.</span>
                </div></div>
            <label className={styles.search}>Search orders
                <input type="search" value={input} onChange={e => setInput(e.target.value)} placeholder="Name, email, order number or tracking"/>
            </label>
        </div>
        <div className={styles.views}>
            <div className={styles.tabs} role="group" aria-label="Order work queues">
                {queueTabs.filter(t => !t.secondary).map(t => <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>{t.label}<span>{counts ? counts[t.id] : '…'}</span></button>)}
            </div>
            <label className={styles.otherViews}>Completed &amp; other records
                <select value={queueTabs.find(t => t.id === tab)?.secondary ? tab : ''} onChange={e => { if (e.target.value) setTab(e.target.value as QueueTab); }}>
                    <option value="">Choose a view</option>
                    {queueTabs.filter(t => t.secondary).map(t => <option key={t.id} value={t.id}>{t.label} ({counts ? counts[t.id] : '…'})</option>)}
                </select>
            </label>
        </div>
        <p className={styles.viewDetail}>{current.detail}</p>
        {result?.noCoa && result.noCoa.length > 0 && (() => {
            const holding = result.noCoa.filter(p => p.waitingOrders > 0), rest = result.noCoa.length - holding.length;
            const table = (rows: typeof holding) => <table><thead><tr><th>Product</th><th>Lot being sold</th><th className={styles.number}>Paid orders waiting</th></tr></thead>
                <tbody>{rows.map(p => <tr key={p.id}><td>{p.name}</td><td>{p.lot || 'No lot recorded'}</td><td className={styles.number}>{p.waitingOrders || ''}</td></tr>)}</tbody></table>;
            return <div className={styles.noCoa} data-holding={holding.length > 0}>
                {holding.length > 0 ? <><p><strong>{holding.reduce((n, p) => n + p.waitingOrders, 0)} paid {holding.reduce((n, p) => n + p.waitingOrders, 0) === 1 ? 'order is' : 'orders are'} waiting on a missing COA.</strong> They can't get a label or be marked shipped until the COA for the current lot is attached under Products.</p>{table(holding)}</>
                    : <p>No paid order is waiting on a missing COA.</p>}
                <details><summary>{holding.length ? `${rest} more ${rest === 1 ? 'product' : 'products'}` : `${result.noCoa.length} ${result.noCoa.length === 1 ? 'product' : 'products'}`} for sale without a COA</summary>{table(result.noCoa.filter(p => !p.waitingOrders))}</details>
            </div>;
        })()}
        {viewError && <div className="notice error"><p role="alert">{viewError}</p><button type="button" className="text-button" onClick={() => fetchPage(0)}>Retry</button></div>}
        {viewReady && result?.mustGoOut && (() => {
            // The 2 p.m. Pacific same-day promise, counted across every tab (lib/ship-cutoff.ts).
            const { today, late } = result.mustGoOut, total = today + late;
            if (!total || tab !== 'to_ship') return null;
            return <div className={styles.cutoff} data-late={late > 0 || undefined}>
                <span className={styles.star} aria-hidden="true">★</span>
                <p><strong>{late > 0 ? `${late} overdue` : ''}{late > 0 && today > 0 ? ' · ' : ''}{today > 0 ? `${today} due today` : ''}</strong>. Pack the orders, hand them to the carrier, then record Dropped off.</p>
            </div>;
        })()}
        {viewReady && result && <p className={styles.summary} role="status">
            {result.total} {result.total === 1 ? 'order' : 'orders'} in {current.label}{q ? ' matching “' + q + '”' : ''}{tab === 'to_ship' || tab === 'label' ? ', oldest first' : ', newest first'}.
            {result.truncated ? ' Only the most recent ' + result.scanned.toLocaleString() + ' orders are included.' : ''}
        </p>}
        {!viewReady ? <p className={styles.empty} role="status">{viewError ? 'Orders for this view are unavailable. Retry to load them.' : 'Loading orders…'}</p> : !visibleRows.length ? <p className={styles.empty}>{q ? 'No orders match this search in ' + current.label + '. Try All.' : 'No orders in ' + current.label + '.'}</p> :
            <table className={styles.table}>
                <thead><tr><th>Order</th><th>Customer</th><th className={styles.number}>Items</th><th className={styles.number}>Total</th><th>Payment</th><th>Shipment</th><th>Label</th><th>Last contact recorded</th><th>Next step</th></tr></thead>
                <tbody>{visibleRows.map(o => { const payment = orderPaymentStatus(o), shipment = orderShipmentStatus(o); const due = tabForOrder(o) === 'to_ship' ? shipDue(o) : null; const urgent = due && due.state !== 'upcoming';
                    // Read once per row. A held order carries the hold tag in Next step, which names the
                    // actual issue, so the generic attention reason above it printed the hold twice.
                    const attention = o.data?.hold ? '' : orderAttentionReason(o);
                    const pendingPayment = ['unpaid', 'review'].includes(o.bucket) ? paymentLine(savedPaymentCheck(o.data?.paymentCheck)) : '';
                    return <tr key={o.id}>
                    <td data-label="Order">{urgent && <span className={styles.star} role="img" aria-label={due.label} title={due.label}>★</span>}<button type="button" className={styles.orderButton} onClick={() => setSelected(o)}>{orderNumber(o.id)}</button>{due && <span className={urgent ? styles.dueUrgent : styles.sub}>{due.label}</span>}<span className={styles.sub}>{new Date(o.created).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span></td>
                    <td data-label="Customer">{o.data?.address?.name || 'Name not recorded'}<span className={styles.sub}>{[place(o), o.data?.email].filter(Boolean).join(' · ')}</span></td>
                    <td data-label="Items" className={styles.number}>{units(o)}</td>
                    <td data-label="Order total" className={styles.number}>{money(Number(o.total) || 0)}</td>
                    <td data-label="Payment"><strong>{payment.label}</strong>{payment.detail && <span className={styles.sub}>{payment.detail}</span>}{pendingPayment && <span className={styles.sub}>{pendingPayment}</span>}</td>
                    <td data-label="Shipment"><strong>{shipment.label}</strong>{shipment.detail && <span className={styles.sub}>{shipment.detail}</span>}{statusLine(o) && <span className={styles.sub}>{statusLine(o)}</span>}</td>
                    <td data-label="Label"><LabelCell order={o}/></td>
                    <td data-label="Last contact recorded" className={styles.messaged}><MessagedCell order={o}/></td>
                    <td data-label="Next step" className={styles.next}>{attention && <span className={styles.attentionReason}>{attention}</span>}{nextStep(o)}</td>
                </tr>; })}</tbody>
            </table>}
        {viewReady && result?.hasMore && <div className={styles.more}><button type="button" className="button button-dark" disabled={loading} onClick={() => fetchPage(rows.length)}>{loading ? 'Loading…' : 'Load more (' + (result.total - rows.length) + ' left)'}</button></div>}

        <details className={styles.help}>
            <summary>Shipping and checkout help</summary>
            <div className={styles.recovery}>
                <h3>Unpaid checkout recovery</h3>
                <p>{checkoutRecovery?.enabled ? 'Enabled for new checkouts' : 'Not enabled'}. One reminder after 48 hours without payment or payment-page activity, with an additional 7.5% off after existing discounts. Internal tests and payments under review are excluded.</p>
                <p>Last scheduler check: {checkoutRecovery?.health?.checkedAt ? new Date(checkoutRecovery.health.checkedAt).toLocaleString() + ' · ' + checkoutRecovery.health.status : 'Not recorded'}. Accepted by the mail provider does not confirm inbox delivery.</p>
            </div>
            <CarrierConnection/>
        </details>

        <Sheet open={Boolean(selected)} onOpenChange={open => { if (!open) setSelected(null); }}>
            <SheetContent side="right" className={styles.panel}>
                {selected && <>
                    <div className={styles.panelHead}><SheetTitle asChild><h2>Order {orderNumber(selected.id)}</h2></SheetTitle></div>
                    <SheetDescription className={styles.panelMeta}>{new Date(selected.created).toLocaleString()} · {money(Number(selected.total) || 0)}</SheetDescription>
                    <OrderResolution order={selected}/>
                    {orderAttentionReason(selected) && <p className={styles.attentionReason}>{orderAttentionReason(selected)}</p>}
                    {statusLine(selected) && <p className={styles.statusLine}>{statusLine(selected)}</p>}
                    {/* Beside the shipment state, not at the foot of the panel. It used to sit below
                        the customer's other orders and the whole contact history, 83% of the way down
                        a 3,600px panel, so nobody scrolled far enough to find it (owner, Nov 23 2026:
                        "i also still dont see the place where a manualy made shipping lable tracking
                        label to enter it"). The manual confirmation form stays under Actions: this one
                        asks the carrier, that one is a person's own word. */}
                    <OrderTracking order={selected} allowed={allowed} busy={busy} onDone={reload}/>
                    {/* Label, delivery and contact for this order and every other order from the same customer (owner, Nov 8 2026). */}
                    <CustomerOrders email={String(selected.data?.email || '')} currentId={selected.id} onOpen={setSelected}/>
                    {!paymentVerificationFailed(selected) && awaitingLabelApproval(selected) && <p className={styles.coaHold}>This label quotes {money(Number(selected.data?.labelApproval?.cents) || 0)}, above your {money(Number(selected.data?.labelApproval?.limitCents) || 0)} automatic limit, so it was not bought. Buying it below approves that cost. Nothing has been charged.</p>}
                    <div className={styles.messageLog}>
                        <h3>Contact history recorded</h3>
                        {messagesOf(selected).items.length
                            ? <ul>{messagesOf(selected).items.map((m, i) => <li key={m.kind + m.at + i}><span>{orderMessageLabel[m.kind]}</span><span className={styles.sub}>{sentAt(m.at)}{m.by && m.kind !== 'auto_reminder' ? ' · ' + m.by : ''}</span></li>)}</ul>
                            : <p className={styles.sub}>No contact is recorded here. Other channels may not be connected.</p>}
                        <p className={styles.sub}>Email times show provider acceptance, not confirmed inbox delivery. Logged phone or text contacts are separate records.</p>
                    </div>
                    <PaymentPanel order={selected} decides={allowed('store:decide')} busy={busy} change={change}/>
                    <OrderDetails order={selected}/>
                    {selected.data?.recovery?.savings > 0 && <p>Additional 7.5% recovery savings: {money(selected.data.recovery.savings)}. Original promo attribution retained.</p>}
                    {recoveryJobs(selected.id).map((j: any) => <p key={j.order_id}>Recovery email: {j.status === 'accepted' ? 'Accepted by mail provider' : j.status === 'review' ? 'Needs manual review' : j.status}. {String(j.reason || '').replaceAll('_', ' ')}{j.accepted_at ? ' · ' + new Date(j.accepted_at).toLocaleString() : ''}</p>)}
                    <div className={styles.actions}>
                        <h3>Actions</h3>
                        {allowed('orders:fulfill') && canPlanPreorder(selected) && <form className="store-form" onSubmit={event => submit(event, 'preorder-plan', () => ({ orderId: selected.id, expectedVersion: selectedPlan.expectedVersion, dispatchDate: selectedPlan.dispatchDate || null, note: selectedPlan.note }), 'preorder-plan:' + selected.id)}>
                            <label className="field">Revised dispatch estimate (UTC)<input type="date" name="preorderDispatchDate" min={new Date().toISOString().slice(0, 10)} value={selectedPlan.dispatchDate} disabled={busy} onChange={event => editPreorderPlan('dispatchDate', event.target.value)}/></label>
                            <label className="field">Estimate check notes<input name="preorderPlanNote" value={selectedPlan.note} disabled={busy} minLength={10} maxLength={500} required onChange={event => editPreorderPlan('note', event.target.value)}/></label>
                            <p>Leave the date blank until confirmed. Saving assigns the current estimate to you and records when you checked it. Stock release remains a separate action.</p>
                            <button className="button button-dark" disabled={busy || selectedPlan.note.trim().length < 10}>Save estimate and take ownership</button>
                        </form>}
                        {allowed('orders:fulfill') && preorderAwaitingRelease(selected.data) && !selected.data?.hold && !paymentVerificationFailed(selected) && ['paid', 'shipped'].includes(selected.status) && <form className="store-form" onSubmit={event => { event.preventDefault(); const order = selected; if (!window.confirm('Confirm the ordered preorder stock is physically available and ready to pack? This releases automatic label purchase after the configured delay. No message is sent.')) return; void submit(event, 'preorder-release', () => ({ orderId: order.id, expectedVersion: order.version, note: releaseNotes[order.id] || '' }), 'preorder-release:' + order.id); }}>
                            <label className="field">Confirm preorder stock is ready<input name="preorderReadyNote" value={releaseNotes[selected.id] || ''} disabled={busy} onChange={event => { const note = event.target.value; setReleaseNotes(previous => ({ ...previous, [selected.id]: note })); markDraft('preorder-release:' + selected.id); }} minLength={10} maxLength={500} required placeholder="Record the stock/lot check and who confirmed it"/></label>
                            <button className="button button-dark" disabled={busy || (releaseNotes[selected.id] || '').trim().length < 10}>Release preorder for packing</button>
                        </form>}
                        {paymentVerificationFailed(selected) && <p className={styles.coaHold}>Resolve the payment verification issue before buying a label or confirming shipment. Fulfillment controls are unavailable while this payment needs review.</p>}
                        {onWinBack && selected.bucket === 'unpaid' && selected.data?.email && <label className={styles.otherViews}>Prepare a follow-up after checking history
                            <select value="" disabled={busy} onChange={e => { if (e.target.value) onWinBack(selected, e.target.value); }} aria-label="Prepare a follow-up draft">
                                <option value="">Choose a draft</option>{winBackTemplates.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                            </select>
                        </label>}
                        <div className={styles.nextGroup}>{dismissButton(selected)}{archiveButton(selected)}</div>
                        {tabForOrder(selected) === 'to_ship' && <p className={styles.panelMeta}><a className="text-button" href={'/api/admin/pick-list?id=' + encodeURIComponent(selected.id)} target="_blank" rel="noopener">Pick list for this order</a></p>}
                        {selected.data?.hold ? <div className={styles.hold}>
                            <p><strong>On hold: {issueLabel(selected.data.hold.issue)}</strong>{selected.data.hold.note ? ' · ' + selected.data.hold.note : ''}<br/><span className={styles.panelMeta}>By {selected.data.hold.by} · {new Date(selected.data.hold.at).toLocaleString()}. No label or shipping until the hold is cleared.</span></p>
                            {onClearHold && <button type="button" className="text-button" disabled={busy} onClick={() => { const order = selected; void onClearHold(order).then(() => setSelected(null)); }}>Clear hold (problem solved)</button>}
                        </div> : onReportProblem && !['closed', 'delivered', 'test'].includes(selected.bucket) && <form className={styles.problem} onSubmit={event => { event.preventDefault(); const order = selected; setSelected(null); void onReportProblem(order, problem); }}>
                            <p><strong>Report a problem</strong> <span className={styles.panelMeta}>Holds the order (no label, no shipping) and opens an email to the customer. Nothing is sent until you press Send.</span></p>
                            <label>What is wrong<select value={problem.issue} onChange={e => setProblem({ ...problem, issue: e.target.value })}>{issueTypes.filter(([k]) => !['partner', 'vendor', 'coa'].includes(k)).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                            <label>Note (optional)<input value={problem.note} maxLength={500} onChange={e => setProblem({ ...problem, note: e.target.value })} placeholder="e.g. Restock expected late November"/></label>
                            <button type="submit" className="button button-dark" disabled={busy}>Hold order and prepare reply</button>
                        </form>}
                        {onEmailCustomer && selected.data?.email && <button type="button" className="button button-dark" disabled={busy} onClick={() => { const order = selected; setSelected(null); onEmailCustomer(order); }}>Open customer history &amp; reply</button>}
                        {canReconcile(selected) && <button type="button" className="button button-dark" disabled={busy} onClick={() => reconcile(selected)}>Check payment status</button>}
                        {canCancelUnpaid(selected) && <button type="button" className="text-button" disabled={busy} onClick={() => cancelUnpaid(selected)}>Cancel unpaid order</button>}
                        {allowed('orders:fulfill') && !fulfillmentBlock(selected) && <ShippingLabel order={selected} onDone={reload}/>}
                        {allowed('orders:fulfill') && !fulfillmentBlock(selected) && ['paid', 'shipped'].includes(selected.status) && (selected.data?.shipment
                            ? <details className={styles.manual}><summary>Manual confirmation: your own statement, not checked with the carrier (use only if EasyPost cannot read the number)</summary><ManualForm order={selected} formGeneration={formGeneration} submit={submit} markDraft={markDraft} busy={busy}/></details>
                            : <ManualForm order={selected} formGeneration={formGeneration} submit={submit} markDraft={markDraft} busy={busy}/>)}
                        {!allowed('orders:fulfill') && !canReconcile(selected) && <p className={styles.panelMeta}>No actions available for your role on this order.</p>}
                    </div>
                </>}
            </SheetContent>
        </Sheet>
    </section>;
}

function ManualForm({ order, formGeneration, submit, markDraft, busy }: { order: QueueRow; formGeneration: number; submit: Props['submit']; markDraft: Props['markDraft']; busy: boolean }) {
    const key = 'order:' + order.id;
    return <form key={formGeneration} className="form-row" onChangeCapture={() => markDraft(key)} onSubmit={e => submit(e, 'order', d => ({ ...d, id: order.id }), key)}>
        <Field label="Tracking number / carrier" name="tracking" defaultValue={order.data?.tracking}/>
        <Field label="Manual fulfillment confirmation" name="status"><select name="status"><option value="shipped">Handed to carrier (store confirmation)</option><option value="delivered">Delivered (store confirmation)</option></select></Field>
        <button className="button button-dark" disabled={busy}>Update fulfillment</button>
    </form>;
}
