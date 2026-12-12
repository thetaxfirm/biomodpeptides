'use client';
import { adminTabs, adminSections, tabLabel, validAdminTab } from '@/lib/admin-navigation';
import { AdminRewards } from './admin-rewards';
import { ContactsAdmin } from './contacts-admin';
import { AffiliateProgram } from './affiliate-program';
import { RestaurantPartners } from './restaurant-partners-admin';
import { TrafficDiagnostics } from './traffic-diagnostics';
import { ChangeHistory } from './change-history';
import { AdminProducts } from './admin-products';
import { AdminShippingSettings } from './admin-shipping-settings';
import { AdminOrderAlerts } from './admin-order-alerts';
import { PromoAnalytics } from './promo-analytics';
import { CoaAutomation } from './coa-automation';
import type { RequestQueueResult, RequestWork } from '@/lib/admin-request-queue';
import { RequestInbox, type CustomerRequest, type PrepareReplyInput, type AttachmentCheck, type AttachmentCheckInput, type ReplySummary, type DeskOptions, type RequestForward, type CaseEntry, type ExternalReply } from './request-inbox';
import type { RequestIssue } from '@/lib/request-issues';
import { supportsPacks } from '@/lib/packs';
import { SearchPublishing } from './seo-admin';
import { SalesDiagnostics } from './sales-diagnostics';
import { Fragment, useEffect, useRef, useState, FormEvent } from 'react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useStore, api, report } from './provider';
import { AuthPage } from './account';
import { Field, Choice, Check, Blank, formData } from './primitives';
import { money } from '@/lib/catalog';
import { toast } from 'sonner';
import { OrdersAdmin } from './orders-admin';
import { TeamAdmin } from './team-admin';
import { SiteUpdates } from './site-updates';
import { AdminOverview } from './admin-overview';
import { AdminPresales } from './admin-presales';
import { permissionsFor, roleDetails, isStaffRole, tabPermission, type StaffRole } from '@/lib/staff';
import nav from './admin-nav.module.css';
import theme from './admin-theme.module.css';
import { readTheme, saveTheme, applyTheme, type Theme } from '@/lib/admin-theme';
export function Admin({ initialTab = 'overview', initialRequest, initialProduct }: { initialTab?: string; initialRequest?: string; initialProduct?: string } = {}) {
    const linkedRequest = initialRequest && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(initialRequest) ? initialRequest.toLowerCase() : null;
    type Scope = { owner: string | null; tenure: number; lifetime: number; active: boolean };
    type Operation = { scope: Scope; lifetime: number };
    type View = Operation & { data: any; error: string; loading: boolean; loadedAt: number | null };
    const { store, ready, loadError, refresh } = useStore();
    const owner = ready && store.admin ? store.customer?.id || null : null;
    const principal = owner ? owner + ':' + (store.staffRole || '') + ':' + [...(store.permissions || [])].sort().join(',') : null;
    const scopeRef = useRef<Scope>({ owner: principal, tenure: 0, lifetime: 0, active: false });
    if (scopeRef.current.owner !== principal) scopeRef.current = { owner: principal, tenure: scopeRef.current.tenure + 1, lifetime: 0, active: false };
    const scope = scopeRef.current;
    const renderedLifetime = scope.lifetime;
    const requestedTab = linkedRequest ? 'requests' : validAdminTab(initialTab);
    const [selectedTab, setSelectedTab] = useState(requestedTab);
    const [productViewRequest, setProductViewRequest] = useState<{id:string;token:number}>({id:'',token:0});
    const [orderViewRequest, setOrderViewRequest] = useState<{ tab: string; revision: number }>({ tab: 'to_ship', revision: 0 });
    const [view, setView] = useState<View>({ scope, lifetime: 0, data: null, error: '', loading: false, loadedAt: null });
    const [edited, setEditedState] = useState<any>(null);
    const [busy, setBusy] = useState(false);
    const [q, setQState] = useState('');
    const [flags, setFlagsState] = useState({ presalesEnabled: false, rewardsEnabled: false, affiliateEnabled: false });
    const [retryingAccess, setRetryingAccess] = useState(false);
    // This browser's own night-mode choice. Never read from or written to the store: see
    // lib/admin-theme.ts for why it is a device preference rather than a setting.
    const [night, setNight] = useState<Theme>('light');
    useEffect(() => { const saved = readTheme(); setNight(saved); applyTheme(saved); }, []);
    const [dirty, setDirty] = useState(false);
    const [formGeneration, setFormGeneration] = useState(0);
    const formGenerationRef = useRef(0);
    const drafts = useRef({ revision: 0, forms: new Map<string, number>() });
    // Stable reply-desk reads: live reply status, picker options and reply rules. Never send.
    const deskApi = useRef({
        queue: async (input: Record<string, unknown>) => { const response = await fetch('/api/admin/requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'queue', ...input }) }); const result = await response.json() as RequestQueueResult & { error?: string }; if (!response.ok) throw new Error(result.error || 'Could not load requests.'); return result; },
        work: async (input: Record<string, unknown>) => { const response = await fetch('/api/admin/requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'work', ...input }) }); const result = await response.json() as { work: RequestWork; error?: string }; if (!response.ok) throw new Error(result.error || 'Could not save work details.'); return result.work; },
        refresh: async (ids: string[], focusId?: string | null) => { const result = await api('admin-request-replies', { ids: ids.slice(0, 200), refreshRequests: false, focusId }); return { requests: result.requests as CustomerRequest[], replies: result.replies as Record<string, ReplySummary>, forwards: result.forwards as Record<string, RequestForward[]>, activity: result.activity as Record<string, { at: number; text: string }[]>, issues: result.issues as Record<string, RequestIssue>, external: result.external as Record<string, ExternalReply[]>, ...(result.customerContext ? { customerContext: result.customerContext } : {}) }; },
        refer: async (input: { id: string; note: string }) => await api('admin-request-refer', input) as { data: Record<string, unknown>; status: string; message?: string },
        forward: async (input: { id: string; to: string; note: string }) => (await api('admin-request-forward', input)).forward as RequestForward,
        issue: async (input: { id: string; issue: string; resolutions: string[]; note: string }) => (await api('admin-request-issue', input)).issue as RequestIssue,
        lot: async (input: { id: string; labelLot: string | null; expectedLot: string | null }) => await api('admin-request-lot', input) as { data: Record<string, unknown> },
        cases: async () => (await api('admin-case-log', {})).cases as CaseEntry[],
        markReplied: async (input: { id: string; note: string }) => (await api('admin-mark-replied', input)).reply as ExternalReply,
        templates: async (id: string) => (await api('admin-win-back-preview', { id })).templates as { id: string; label: string; why: string; body: string }[],
        attachments: async (input: AttachmentCheckInput) => await api('admin-reply-attachments', input) as AttachmentCheck,
        // The files that came with a conversation's mailbox emails whose text does not name them (lib/request-attachments.ts).
        files: async (requestIds: string[]) => { const query = new URLSearchParams({ list: '1' }); for (const id of requestIds.slice(0, 5)) query.append('request', id); const response = await fetch('/api/admin/request-attachment?' + query.toString(), { cache: 'no-store' }); const result = await response.json() as { files?: Record<string, string[]>; error?: string }; if (!response.ok) throw new Error(result.error || 'Could not list the files.'); return result.files || {}; },
        options: async () => await api('admin-reply-desk', {}) as DeskOptions,
        rule: async (input: { rule?: string; removeId?: string; issue?: string | null; careName?: string }) => await api('admin-reply-rule', input) as DeskOptions,
    }).current;
    // Counts accepted snapshots so the order queue reloads after every refresh or saved action.
    const loadCount = useRef(0);
    const readOperation = useRef<Operation | null>(null);
    const actionOperation = useRef<Operation | null>(null);
    const accessOperation = useRef<Operation | null>(null);
    const current = (request: Operation) => request.scope === scopeRef.current && request.scope.active && request.lifetime === request.scope.lifetime;
    const renderOperation = { scope, lifetime: renderedLifetime };
    const currentForm = () => current(renderOperation) && formGeneration === formGenerationRef.current;
    const shown = view.scope === scope && view.lifetime === scope.lifetime ? view : { data: null, error: '', loading: true, loadedAt: null };
    const data = shown.data;
    const openedProduct = useRef('');
    useEffect(() => {
        if (!initialProduct || !data?.products?.length || (data.section && data.section !== 'products')) return;
        const identity=scope.tenure+':'+scope.lifetime+':'+initialProduct;
        if(openedProduct.current===identity || drafts.current.forms.size) return;
        const product=data.products.find((p:any)=>String(p.id)===initialProduct || p.slug===initialProduct);
        if(product) {openedProduct.current=identity;setEdited(product);}
    },[initialProduct,data?.products,scope,scope.lifetime]);
    const pausedRead = 'Refresh paused to protect unsaved edits. Save or discard your edits, then refresh administration.';
    function remountCleanForms() { formGenerationRef.current += 1; setFormGeneration(formGenerationRef.current); }
    function markDraft(key: string) {
        if (!currentForm()) return;
        drafts.current.revision += 1;
        drafts.current.forms.set(key, drafts.current.revision);
        setDirty(true);
        return drafts.current.revision;
    }
    function clearDraft(key: string) {
        drafts.current.revision += 1;
        drafts.current.forms.delete(key);
        setDirty(drafts.current.forms.size > 0);
    }
    function completeDraft(key: string, revision: number | undefined) {
        if (currentForm() && revision !== undefined && drafts.current.forms.get(key) === revision) clearDraft(key);
    }
    function setEdited(value: any) {
        if (!currentForm()) return;
        if (value) markDraft('product'); else clearDraft('product');
        setEditedState(value);
    }
    function setQ(value: string) { if (current(renderOperation)) setQState(value); }
    function setFlags(value: typeof flags) { if (currentForm()) { markDraft('config'); setFlagsState(value); } }
    function selectTab(value: string) {
        if (current(renderOperation) && !drafts.current.forms.size && !actionOperation.current) {
            const tab = validAdminTab(value);
            setSelectedTab(tab);
            if (data?.section) void load(renderOperation, tab);
            if (tab !== 'requests') setFocusRequest(null);
            if (typeof window !== 'undefined') {
                const url = new URL(window.location.href);
                url.searchParams.set('tab', tab);
                if (tab !== 'requests') url.searchParams.delete('request');
                window.history.replaceState(null, '', url.pathname + url.search + url.hash);
            }
        }
    }
    function openOverviewWork(tab: string, orderView?: string) {
        if (!current(renderOperation) || drafts.current.forms.size || actionOperation.current) return;
        if (tab === 'products' && orderView) setProductViewRequest(previous => ({id:orderView,token:previous.token+1}));
        if (tab === 'orders' && orderView) setOrderViewRequest(previous => ({ tab: orderView, revision: previous.revision + 1 }));
        selectTab(tab);
    }
    function discardDrafts() {
        if (!currentForm() || actionOperation.current) return;
        drafts.current.revision += 1;
        drafts.current.forms.clear();
        setDirty(false); setEditedState(null);
        setFlagsState({ presalesEnabled: Boolean(data.config.presalesEnabled), rewardsEnabled: Boolean(data.config.rewardsEnabled), affiliateEnabled: Boolean(data.config.affiliateEnabled) });
        remountCleanForms();
    }
    async function load(request: Operation, targetSection = selectedTab) {
        if (!owner || !current(request)) return;
        if (drafts.current.forms.size) {
            setView(previous => ({ ...previous, error: pausedRead }));
            return;
        }
        // A successful action may supersede an older read. Edits made while a
        // clean read is in flight also invalidate it, preserving all form values.
        const read = { ...request };
        const draftRevision = drafts.current.revision;
        readOperation.current = read;
        setView(previous => ({ ...previous, loading: true }));
        try {
            const result = await api('admin?section=' + encodeURIComponent(targetSection));
            if (!result || typeof result!=='object' || !['products','campaigns','orders','requests'].every(key=>result[key]===undefined||Array.isArray(result[key])) ||
                (result.config!==undefined && (!result.config || !result.config.packDiscounts || !Number.isFinite(result.config.freeShippingAt)))) throw new Error('Admin details unavailable');
            if (!current(read) || readOperation.current !== read) return;
            if (draftRevision !== drafts.current.revision || drafts.current.forms.size) {
                setView(previous => ({ ...previous, error: pausedRead }));
                return;
            }
            loadCount.current += 1;
            setView(previous => ({ ...request, data: {products:[],campaigns:[],orders:[],requests:[],config:{packDiscounts:{},freeShippingAt:0},...(previous.scope===scope && previous.data?.role===result.role && JSON.stringify(previous.data?.permissions||[])===JSON.stringify(result.permissions||[])?previous.data:{}),...result}, error: '', loading: false, loadedAt: Date.now() }));
            if(result.section && result.section!==targetSection) setSelectedTab(result.section);
            setFlagsState({ presalesEnabled: Boolean(result.config?.presalesEnabled), rewardsEnabled: Boolean(result.config?.rewardsEnabled), affiliateEnabled: Boolean(result.config?.affiliateEnabled) });
            // Uncontrolled inputs and controlled program flags now share the
            // same accepted snapshot. Never remount on errors or while dirty.
            remountCleanForms();
        } catch (error) {
            if ((error as {status?:number})?.status===403 && current(read) && readOperation.current===read) {
                drafts.current={revision:drafts.current.revision+1,forms:new Map()};setDirty(false);setEditedState(null);setFocusRequest(null);
                setView({...request,data:null,error:'Administrator access changed. Reloading the permitted sections.',loading:false,loadedAt:null});
                setSelectedTab('overview');
                if(targetSection!=='overview') await load(request,'overview');
                void refresh().catch(()=>{});
                return;
            }
            if (current(read) && readOperation.current === read) setView(previous => ({ ...previous, error: previous.data
                ? 'Store administration could not refresh. Your last loaded information is still shown. Retry to check the latest details.'
                : 'Store administration could not load. Please retry.' }));
        } finally {
            if (readOperation.current === read) {
                readOperation.current = null;
                if (current(read)) setView(previous => ({ ...previous, loading: false }));
            }
        }
    }
    function retryDetails() {
        if (!current(renderOperation) || readOperation.current || actionOperation.current || drafts.current.forms.size) return;
        void load(renderOperation);
    }
    async function retryAccess() {
        if (!current(renderOperation) || accessOperation.current) return;
        const request = renderOperation;
        accessOperation.current = request;
        setRetryingAccess(true);
        try { await refresh(); }
        catch (error) { if (current(request)) report(error); }
        finally {
            if (accessOperation.current === request) accessOperation.current = null;
            if (current(request)) setRetryingAccess(false);
        }
    }
    useEffect(() => {
        scope.active = true;
        scope.lifetime += 1;
        readOperation.current = null;
        actionOperation.current = null;
        accessOperation.current = null;
        drafts.current = { revision: 0, forms: new Map() };
        setView({ scope, lifetime: scope.lifetime, data: null, error: '', loading: Boolean(owner), loadedAt: null });
        setEditedState(null); setQState(''); setBusy(false); setRetryingAccess(false); setDirty(false);
        setSelectedTab(requestedTab);
        setFlagsState({ presalesEnabled: false, rewardsEnabled: false, affiliateEnabled: false });
        if (owner) void load({ scope, lifetime: scope.lifetime }, requestedTab);
        return () => { scope.active = false; scope.lifetime += 1; };
    }, [scope]);
    useEffect(() => {
        if (!drafts.current.forms.size && !actionOperation.current) setSelectedTab(requestedTab);
    }, [requestedTab]);
    async function change(action: string, body: any, onSaved?: (result: any) => void, refreshStore = false) {
        if (!owner || !currentForm() || actionOperation.current) return;
        const request = renderOperation;
        actionOperation.current = request;
        // An earlier read must not refresh fields during a save.
        drafts.current.revision += 1;
        setBusy(true);
        try {
            const result = await api('admin-' + action, body);
            if (!current(request)) return;
            onSaved?.(result);
            await load(request);
            if (refreshStore && current(request)) await refresh();
        } catch (error) {
            if (current(request)) report(error);
        } finally {
            if (actionOperation.current === request) actionOperation.current = null;
            if (current(request)) setBusy(false);
        }
    }
    const [focusRequest, setFocusRequest] = useState<string | null>(linkedRequest);
    useEffect(() => { setFocusRequest(linkedRequest); }, [linkedRequest]);
    // Orders → Email customer: open (or reuse) that order's conversation in the reply desk.
    async function emailCustomer(orderId: string) {
        let requestId: string | null = null;
        await change('order-conversation', { orderId }, result => { requestId = result.requestId; toast.success(result.message || 'Conversation opened.'); });
        if (requestId) { setFocusRequest(requestId + '|' + Date.now()); selectTab('requests'); }
    }
    async function winBack(orderId: string, template: string) {
        let requestId: string | null = null;
        await change('win-back', { orderId, template }, result => { requestId = result.requestId; toast.success(result.message || 'Draft ready.'); });
        if (requestId) { setFocusRequest(requestId + '|' + Date.now()); selectTab('requests'); }
    }
    async function reportProblem(orderId: string, problem: { issue: string; note: string }) {
        let requestId: string | null = null;
        await change('order-hold', { orderId, issue: problem.issue, note: problem.note }, result => { requestId = result.requestId; toast.success(result.message || 'Order on hold.'); });
        if (requestId) { setFocusRequest(requestId + '|' + Date.now()); selectTab('requests'); }
    }
    async function prepareReply(input: PrepareReplyInput): Promise<ReplySummary> {
        if (!owner || !currentForm() || actionOperation.current || drafts.current.forms.size || readOperation.current) throw new Error('Save other edits or finish refreshing before preparing a reply.');
        const request = renderOperation;
        actionOperation.current = request;
        drafts.current.revision += 1;
        setBusy(true);
        try {
            const result = await api('admin-request-reply', input);
            if (!current(request)) throw new Error('Your admin session changed. Sign in again before reviewing this reply.');
            if (!result.reply) throw new Error('The reply status is unavailable. Refresh administration before trying again.');
            // The desk follows reply status on its own, so no full administration reload here.
            return result.reply;
        } finally {
            if (actionOperation.current === request) actionOperation.current = null;
            if (current(request)) setBusy(false);
        }
    }
    async function submit(e: FormEvent<HTMLFormElement>, action: string, transform: (d: any) => any = d => d, draftKey = action) {
        e.preventDefault();
        if (!currentForm() || actionOperation.current) return;
        const submittedRevision = drafts.current.forms.get(draftKey);
        try {
            await change(action, transform(formData(e.currentTarget)), result => {
                toast.success(result.message || 'Saved');
                // Keep any edits made after submitting, and drafts in other forms.
                if (drafts.current.forms.get(draftKey) === submittedRevision) {
                    clearDraft(draftKey);
                    if (action === 'product') setEditedState(null);
                }
            }, true);
        } catch (error) { if (current(renderOperation)) report(error); }
    }
    const accessFailure = loadError ? <div className="notice error"><p role="alert">{ready ? 'Administrator access could not refresh. The last loaded information is still shown.' : 'Administrator access could not load. Please retry.'}</p><button type="button" className="button button-dark" disabled={retryingAccess} onClick={retryAccess}>{retryingAccess ? 'Retrying access…' : 'Retry administrator access'}</button></div> : null;
    const readFailure = shown.error ? <div className="notice error"><p role="alert">{shown.error}</p><button type="button" className="button button-dark" disabled={shown.loading || busy || dirty} onClick={retryDetails}>{shown.loading ? 'Refreshing administration…' : 'Retry administration'}</button></div> : null;
    if (!ready) return <section aria-busy={retryingAccess}><h1>TryBiomod Administration</h1>{accessFailure || <p role="status">Loading administrator access…</p>}</section>;
    if (!store.customer) return <AuthPage returnTo={'/admin?tab=' + selectedTab + (linkedRequest ? '&request=' + linkedRequest : '')}/>;
    if (!store.admin) return <Blank title="Administrator access required.">Sign in with an authorized Biomod administrator account.</Blank>;
    if (!data) return <section aria-busy={shown.loading}><h1>TryBiomod Administration</h1>{accessFailure}{readFailure || <p role="status">Loading store administration…</p>}</section>;
    // The server decides access; this only hides what the role cannot use. A response from
    // before staff roles carried no permissions and meant full (manager) access.
    const role: StaffRole | null = isStaffRole(data.role) ? data.role : null;
    const permissions: string[] = Array.isArray(data.permissions) ? data.permissions : permissionsFor('manager');
    const allowed = (permission: string) => permissions.includes(permission);
    const visibleTabs = adminTabs.filter(([tab]) => allowed(tabPermission[tab]) && (tab !== 'restaurants' || role === 'owner'));
    const sections = adminSections
        .map(section => ({ label: section.label, tabs: section.tabs.filter(tab => visibleTabs.some(([value]) => value === tab)) }))
        .filter(section => section.tabs.length > 0);
    const activeTab = visibleTabs.some(([tab]) => tab === selectedTab) ? selectedTab : visibleTabs.some(([tab]) => tab === 'orders') ? 'orders' : visibleTabs[0]?.[0] || 'orders';
    return <Fragment key={scope.tenure + ':' + scope.lifetime}><div className="page-heading"><h1>TryBiomod Administration</h1><p>Shared store dashboard for trybiomod.com. Signed in as {store.customer.email}{role ? ' (' + roleDetails[role].label + ')' : ''}.</p></div>{accessFailure}{readFailure}
<div className="catalog-toolbar"><button type="button" className="button button-dark" disabled={shown.loading || busy || dirty} onClick={retryDetails}>{shown.loading ? 'Refreshing administration…' : 'Refresh administration'}</button>{shown.loadedAt && <p>Administration loaded at <time dateTime={new Date(shown.loadedAt).toISOString()}>{new Date(shown.loadedAt).toLocaleTimeString()}</time>.</p>}</div>
{dirty && <div className="notice"><p role="status">Save or discard unsaved edits before refreshing or switching tabs. Use Discard product draft to close the product editor without saving.</p><button type="button" className="text-button" disabled={busy} onClick={discardDrafts}>Discard unsaved edits</button></div>}
<Tabs value={activeTab} onValueChange={selectTab} orientation="vertical" className={nav.shell}><TabsList className={nav.tabs}>{sections.map(section => {
    const held = (tab: string) => tab !== selectedTab && (dirty || busy);
    if (section.tabs.length === 1) return <TabsTrigger key={section.tabs[0]} value={section.tabs[0]} disabled={held(section.tabs[0])}>{tabLabel(section.tabs[0])}</TabsTrigger>;
    // Showing the page it is already on, so the section reads as where you are rather than
    // always naming the first page behind it.
    const open = section.tabs.includes(activeTab);
    const target = open ? activeTab : section.tabs[0];
    return <div key={section.label} role="none" className={nav.section + (open ? ' ' + nav.sectionOpen : '')}>
        <button type="button" className={nav.sectionLabel} aria-expanded={open} disabled={held(target)} onClick={() => selectTab(target)}>{section.label}{open ? ' · ' + tabLabel(activeTab) : ''}</button>
        <div className={nav.sectionMenu}>{section.tabs.map(tab => <TabsTrigger key={tab} value={tab} disabled={held(tab)}>{tabLabel(tab)}</TabsTrigger>)}</div>
    </div>;
})}</TabsList>
<TabsContent value="overview">{(!data.section || data.section === 'overview') ? <>{activeTab === 'overview' && <AdminOverview reloadToken={loadCount.current} onOpen={openOverviewWork}/>}</> : activeTab === 'overview' ? <p role="status">{shown.loading ? 'Loading this section…' : 'This section could not load. Use Retry administration above.'}</p> : null}</TabsContent>
<TabsContent value="settings">{(!data.section || data.section === 'settings') ? <><section className={theme.row} aria-label="Night mode"><div className={theme.copy}><h2>Night mode</h2><p>Dark colours for administration on this device only. It is remembered in this browser, is never saved to the store, and changes nothing for anyone else or for customers.</p></div><button type="button" role="switch" aria-checked={night === 'dark'} aria-label="Night mode" className={theme.slider} onClick={() => { const next: Theme = night === 'dark' ? 'light' : 'dark'; setNight(next); saveTheme(next); applyTheme(next); }}/></section><form key={formGeneration} className="store-form" onChangeCapture={() => markDraft('config')} onSubmit={e => submit(e, 'config', d => ({ ...flags, expectedVersion: data.settingsVersion, packDiscounts: Object.fromEntries([3, 5, 10].map(n => [n, d['pack' + n] === '' ? null : Number(d['pack' + n])]))}))}><h2>Mix-and-match discounts</h2><p>Single vials and bottles use the product price. These discounts apply to mixed packs. Edit fixed-pack totals under Products.</p><div className="form-row">{[3, 5, 10].map(n => <Field key={n} label={n + '-item discount (%)'} name={'pack' + n} type="number" required={false} defaultValue={data.config.packDiscounts[n]?.toString() || ''}/>)}</div><h2>Programs</h2><Check checked={flags.presalesEnabled} onChange={v => setFlags({ ...flags, presalesEnabled: v })}>Enable scheduled presale campaigns</Check><Check checked={flags.rewardsEnabled} onChange={v => setFlags({ ...flags, rewardsEnabled: v })}>Enable rewards</Check><Check checked={flags.affiliateEnabled} onChange={v => setFlags({ ...flags, affiliateEnabled: v })}>Enable affiliate program</Check><button className="button button-dark" disabled={busy}>Save store settings</button></form>{allowed('store:write') && <AdminShippingSettings key={'shipping:' + formGeneration} config={data.config} version={data.settingsVersion} busy={busy} onDraft={() => markDraft('shipping')} onSaved={(revision, config, version) => { if (!currentForm()) return; completeDraft('shipping', revision); setView(previous => ({ ...previous, data: { ...previous.data, settingsVersion: version, config: { ...previous.data.config, ...config } } })); }}/>}{allowed('store:write') && <AdminOrderAlerts key={'alerts:' + formGeneration} busy={busy} onDraft={section => markDraft('order-alerts:' + section)} onSaved={(section, revision) => completeDraft('order-alerts:' + section, revision)}/>}<p className="notice">Payment status: {store.payment.state.replaceAll('_', ' ')}. Merchant credentials and account-provider settings are configured securely on the server.</p></> : activeTab === 'settings' ? <p role="status">{shown.loading ? 'Loading this section…' : 'This section could not load. Use Retry administration above.'}</p> : null}</TabsContent>
<TabsContent value="products">{(!data.section || data.section === 'products') ? <>{allowed('catalog:write') && <AdminProducts viewRequest={productViewRequest} batchRecords={data.batchRecords || []} canRelease={allowed('store:decide')} limited={data.role === 'catalog'} products={data.products} edited={edited} query={q} busy={busy} formKey={formGeneration} onQuery={setQ} onEdit={setEdited} onCancel={() => setEdited(null)} onDraft={() => markDraft('product')} onSave={e => submit(e, 'product', d => ({ id: edited.id, expectedVersion: edited.editVersion, ...(d.batchChanged === 'true' ? { expectedBatch: (() => { const r = data.batchRecords?.find((record: any) => record.productId === edited.id); return r ? { lot: r.lot, reportRef: r.reportRef, coaAvailable: r.coaAvailable } : null; })(), batch: { lot: d.batchLot.trim() || null, reportRef: d.batchReportRef || null, coaAvailable: d.batchCoaAvailable === 'on' } } : {}), releaseReviewed: d.releaseReviewed === 'on', releaseReason: d.releaseReason || '', expectedStock: edited.stockQuantity ?? null, ...(edited.availability ? { availability: edited.availability } : {}), preorder: edited.preorder ? { enabled: Boolean(edited.preorder.enabled), percentOff: Number(d.preorderPercent), ships: d.preorderShips } : null, sale: d.salePercent ? { enabled: Boolean(edited.sale?.enabled), percentOff: Number(d.salePercent), starts: new Date(d.saleStarts).toISOString(), ends: new Date(d.saleEnds).toISOString() } : null, price: Math.round(Number(d.price) * 100), ...(supportsPacks(edited) ? { packPricingMode: d.packPricingMode || undefined, packPrices: Object.fromEntries([3,5,10].map(n => [n, d['fixed' + n] === '' ? null : Math.round(Number(d['fixed' + n]) * 100)])) } : {}), stockQuantity: d.stockQuantity === '' ? null : Number(d.stockQuantity), maxQuantity: Number(d.maxQuantity), inStock: edited.inStock, purchasable: edited.purchasable }))}/>}</> : activeTab === 'products' ? <p role="status">{shown.loading ? 'Loading this section…' : 'This section could not load. Use Retry administration above.'}</p> : null}</TabsContent>
<TabsContent value="presales">{(!data.section || data.section === 'presales') ? <><AdminPresales key={formGeneration} campaigns={data.campaigns} products={data.products} enabled={data.config.presalesEnabled} busy={busy} onDraft={() => markDraft('campaign') || 0} onDiscard={revision => completeDraft('campaign', revision)} onChange={(campaign, patch) => change('campaign', { ...campaign, ...patch, active: Boolean(patch.active ?? campaign.active) })} onSave={(e, campaign) => submit(e, 'campaign', d => ({ ...d, ...(campaign ? { id: campaign.id, version: campaign.version, archived: campaign.archived || false } : {}), starts: new Date(d.starts).toISOString(), ends: new Date(d.ends).toISOString(), maxPerCustomer: Number(d.maxPerCustomer), productIds: String(d.productIds || '').split(',').filter(Boolean).map((s: string) => Number(s.trim())), active: Boolean(campaign?.active) }))}/></> : activeTab === 'presales' ? <p role="status">{shown.loading ? 'Loading this section…' : 'This section could not load. Use Retry administration above.'}</p> : null}</TabsContent>
<TabsContent value="orders">{(!data.section || data.section === 'orders') ? <><OrdersAdmin viewRequest={orderViewRequest} reloadToken={loadCount.current} checkoutRecovery={data.checkoutRecovery} allowed={allowed} busy={busy} formGeneration={formGeneration} change={(action, body, onSaved) => change(action, body, onSaved)} submit={submit} markDraft={markDraft} reload={() => load(renderOperation)} onEmailCustomer={allowed('requests:write') ? order => void emailCustomer(order.id) : undefined} onReportProblem={allowed('requests:write') ? (order, problem) => reportProblem(order.id, problem) : undefined} onWinBack={allowed('requests:write') ? (order, template) => void winBack(order.id, template) : undefined} onClearHold={allowed('requests:write') ? order => change('order-hold', { orderId: order.id, clear: true }, result => toast.success(result.message || 'Hold cleared.')) : undefined}/></> : activeTab === 'orders' ? <p role="status">{shown.loading ? 'Loading this section…' : 'This section could not load. Use Retry administration above.'}</p> : null}</TabsContent>{allowed('requests:write') && <TabsContent value="requests" forceMount hidden={activeTab !== 'requests'}><RequestInbox key={scope.tenure + ':' + scope.lifetime + ':' + role + ':' + permissions.join(',')} activeTab={activeTab === 'requests'} requests={data.requests} requestReplies={data.requestReplies || {}} onPrepareReply={prepareReply} onCheckAttachments={deskApi.attachments} onListFiles={deskApi.files} canSend={role === 'owner' || permissions.includes('requests:send')} canDecide={allowed('store:decide')} onLoadQueue={deskApi.queue} onSaveWork={deskApi.work} onRefreshReplies={deskApi.refresh} onLoadOptions={deskApi.options} onSaveRule={deskApi.rule} onRetireDrafts={allowed('store:decide') ? async () => api('admin-retire-reply-drafts', {}) : undefined} onForward={deskApi.forward} onRefer={role === 'owner' || permissions.includes('requests:send') ? deskApi.refer : undefined} onSaveIssue={deskApi.issue} onSetLot={deskApi.lot} onLoadCases={deskApi.cases} onLoadTemplates={deskApi.templates} onMarkReplied={deskApi.markReplied} focusId={focusRequest} automation={data.coaAutomation} busy={busy} dirty={dirty} refreshing={shown.loading} onStatus={async (request, status) => { if (drafts.current.forms.size || readOperation.current) return; await change('request', { id: request.id, status, expectedStatus: request.status }, result => toast.success(result.message || 'Request status updated.')); }}/>{allowed('store:write') && <details className="account-record"><summary style={{ cursor: 'pointer', padding: '12px 0', fontWeight: 600 }}>Email controls and delivery history</summary><CoaAutomation key={'coa:' + formGeneration} report={data.coaAutomation} checkoutRecovery={data.checkoutRecovery} requests={data.requests} busy={busy} dirty={dirty} refreshing={shown.loading} onDraft={() => markDraft('coa-config')} onSave={e => submit(e, 'coa-config', d => ({ enabled: d.enabled === 'on', replyTo: d.replyTo, notifyTo: d.notifyTo || null, businessTo: d.businessTo || null }))} onProcess={async id => { if (drafts.current.forms.size || readOperation.current) return; await change('coa-process', { id }, result => toast.info(result.message || 'COA request processed. Check its outbox status.')); }}/></details>}</TabsContent>}<TabsContent value="rewards">{(!data.section || data.section === 'rewards') ? <>{activeTab === 'rewards' && <AdminRewards/>}</> : activeTab === 'rewards' ? <p role="status">{shown.loading ? 'Loading this section…' : 'This section could not load. Use Retry administration above.'}</p> : null}</TabsContent>
<TabsContent value="search">{(!data.section || data.section === 'search') ? <><SearchPublishing report={data.searchPublishing}/></> : activeTab === 'search' ? <p role="status">{shown.loading ? 'Loading this section…' : 'This section could not load. Use Retry administration above.'}</p> : null}</TabsContent>
<TabsContent value="diagnostics">{(!data.section || data.section === 'diagnostics') ? <><SalesDiagnostics/></> : activeTab === 'diagnostics' ? <p role="status">{shown.loading ? 'Loading this section…' : 'This section could not load. Use Retry administration above.'}</p> : null}</TabsContent>
<TabsContent value="traffic">{(!data.section || data.section === 'traffic') ? <><TrafficDiagnostics/></> : activeTab === 'traffic' ? <p role="status">{shown.loading ? 'Loading this section…' : 'This section could not load. Use Retry administration above.'}</p> : null}</TabsContent>
<TabsContent value="changes">{(!data.section || data.section === 'changes') ? <>{allowed('reports:read') && activeTab === 'changes' && <ChangeHistory key={scope.tenure + ':' + scope.lifetime + ':' + formGeneration}/>}</> : activeTab === 'changes' ? <p role="status">{shown.loading ? 'Loading this section…' : 'This section could not load. Use Retry administration above.'}</p> : null}</TabsContent>
<TabsContent value="affiliates">{(!data.section || data.section === 'affiliates') ? <>{activeTab === 'affiliates' && <AffiliateProgram admin/>}</> : activeTab === 'affiliates' ? <p role="status">{shown.loading ? 'Loading this section…' : 'This section could not load. Use Retry administration above.'}</p> : null}</TabsContent>
<TabsContent value="restaurants">{(!data.section || data.section === 'restaurants') ? <>{activeTab === 'restaurants' && <RestaurantPartners/>}</> : activeTab === 'restaurants' ? <p role="status">{shown.loading ? 'Loading this section…' : 'This section could not load. Use Retry administration above.'}</p> : null}</TabsContent>
<TabsContent value="contacts">{(!data.section || data.section === 'contacts') ? <>{activeTab === 'contacts' && <ContactsAdmin/>}</> : activeTab === 'contacts' ? <p role="status">{shown.loading ? 'Loading this section…' : 'This section could not load. Use Retry administration above.'}</p> : null}</TabsContent>
<TabsContent value="promos">{(!data.section || data.section === 'promos') ? <><PromoAnalytics/></> : activeTab === 'promos' ? <p role="status">{shown.loading ? 'Loading this section…' : 'This section could not load. Use Retry administration above.'}</p> : null}</TabsContent>
<TabsContent value="updates">{(!data.section || data.section === 'updates') ? <>{activeTab === 'updates' && <SiteUpdates reloadToken={loadCount.current}/>}</> : activeTab === 'updates' ? <p role="status">{shown.loading ? 'Loading this section…' : 'This section could not load. Use Retry administration above.'}</p> : null}</TabsContent>
<TabsContent value="team">{(!data.section || data.section === 'team') ? <><TeamAdmin team={data.team ?? null} busy={busy} formKey={formGeneration} onDraft={() => markDraft('staff')} onAdd={e => submit(e, 'staff', d => ({ email: d.email, name: d.name, role: d.role, active: true }))} onChange={(member, patch) => change('staff', { email: member.email, name: member.name, role: patch.role ?? member.role, active: patch.active ?? Boolean(member.active) }, result => toast.success(result.message || 'Saved'))} onSiteUpdates={(member, active) => change('staff-site-updates', { email: member.email, active }, result => toast.success(result.message || 'Saved'))}/></> : activeTab === 'team' ? <p role="status">{shown.loading ? 'Loading this section…' : 'This section could not load. Use Retry administration above.'}</p> : null}</TabsContent></Tabs></Fragment>; }
