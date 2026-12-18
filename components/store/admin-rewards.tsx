'use client';
import { useEffect, useState } from 'react';
import type { RewardEntry } from '@/lib/admin-rewards';
import { pointsEarned, pointsValueCents, rewardsRuleLimits, type RewardsRules } from '@/lib/rewards-rules';
type Customer={id:string;name:string;email?:string;balance?:number};
type Ledger={customer:Customer;balance:number;total:number;entries:RewardEntry[];nextCursor:string|null};
async function call<T>(body:Record<string,unknown>):Promise<T> { const r=await fetch('/api/admin/rewards',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json() as T & {error?:string};if(!r.ok)throw Error(d.error||'Reward request failed.');return d; }
type Program={enabled:boolean;rules:RewardsRules;summary:{available:number;availableValueCents:number;pending:number;members:number;held:{orderId:string;points:number;status:string;email:string|null}[]}};
const ruleFields:[keyof RewardsRules,string][]=[['pointsPerDollar','Points earned per $1 of products'],['pointsPerDollarOff','Points for $1 off'],['minimumRedeem','Minimum points per order'],['maxPercentOfItems','Max share of products (%)'],['pendingDays','Days before points are usable']];
const dollars=(cents:number)=>'$'+(cents/100).toFixed(2);
/** Program status, totals and the rules form. The on/off switch stays in Settings > Programs. */
function RewardsProgram() {
 const [program,setProgram]=useState<Program|null>(null),[draft,setDraft]=useState<Record<string,string>>({}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 async function load(){setBusy(true);setError('');try{const d=await call<Program>({op:'program'});setProgram(d);setDraft(Object.fromEntries(ruleFields.map(([k])=>[k,String(d.rules[k])])));}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 useEffect(()=>{void load();},[]);
 if(!program)return <section aria-label="Rewards program"><h2>Rewards program</h2>{error?<p role="alert">{error}</p>:<p role="status">Loading the rewards program…</p>}</section>;
 const next=Object.fromEntries(ruleFields.map(([k])=>[k,Number(draft[k])])) as RewardsRules;
 const valid=ruleFields.every(([k])=>Number.isSafeInteger(next[k])&&next[k]>=rewardsRuleLimits[k][0]&&next[k]<=rewardsRuleLimits[k][1]);
 const example=valid?pointsEarned(10000,next):0;
 return <section aria-label="Rewards program"><h2>Rewards program</h2>
  <p><strong>{program.enabled?'The program is on.':'The program is off.'}</strong> {program.enabled?'Customers earn and use points.':'Customers see no points and earn nothing.'} Switch it in Settings, under Programs.</p>
  <p>{program.summary.available.toLocaleString()} usable points ({dollars(program.summary.availableValueCents)}) · {program.summary.pending.toLocaleString()} pending · {program.summary.members.toLocaleString()} customers with points</p>
  <form className="store-form" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');setMessage('');try{const d=await call<{message:string}>({op:'rules',rules:next});setMessage(d.message);await load();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>
   <div className="form-row">{ruleFields.map(([k,label])=><label className="field" key={k}>{label}<input type="number" required step={1} min={rewardsRuleLimits[k][0]} max={rewardsRuleLimits[k][1]} value={draft[k]??''} onChange={e=>setDraft(d=>({...d,[k]:e.target.value}))}/></label>)}</div>
   {valid&&<p>A $100 order earns {example} points, worth {dollars(pointsValueCents(example,next))} on a later order.</p>}
   <button className="button button-dark" disabled={busy||!valid}>Save rules</button>
  </form>
  {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
  {program.summary.held.length>0&&<><h3>Points held by unpaid orders</h3><p>These go back to the customer by themselves when the unpaid order is cancelled.</p><ul>{program.summary.held.map(h=><li key={h.orderId}>Order {h.orderId.slice(0,8)} · {h.points} points · {h.email||'customer'} · {h.status.replaceAll('_',' ')}</li>)}</ul></>}
 </section>;
}
/** Wholesale buyers earn no points on past or new orders, and do not get the launch email. */
function RewardsWholesale() {
 const [text,setText]=useState(''),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 useEffect(()=>{void (async()=>{try{setText((await call<{emails:string[]}>({op:'no-points'})).emails.join('\n'));setLoaded(true);}catch(e){setError((e as Error).message);}})();},[]);
 return <section aria-label="Wholesale buyers"><h2>Wholesale buyers</h2>
  <p>Orders placed with these emails earn no points, past or new, and these people do not get the launch email. Everyone else earns on every paid order, including orders from before the program started, once they log in.</p>
  <form className="store-form" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');setMessage('');try{const d=await call<{message:string;emails:string[]}>({op:'no-points-save',emails:text});setText(d.emails.join('\n'));setMessage(d.message);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>
   <label className="field">Wholesale buyer emails, one per line<textarea rows={6} value={text} disabled={!loaded} onChange={e=>setText(e.target.value)} spellCheck={false}/></label>
   <button className="button button-dark" disabled={busy||!loaded}>Save list</button>
  </form>
  {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
 </section>;
}
type Launch={subject:string;html:string;recipients:number;counts:{customers:number;accounts:number;signups:number;optedOut:number;wholesale:number};state:{approved:boolean;approvedBy?:string;approvedAt?:number};progress:{queued:number;sent:number;failed:number};enabled:boolean;owner:boolean};
/** The launch email: read it exactly as customers will, send yourself a test, then an owner sends it. */
function RewardsLaunchEmail() {
 const [launch,setLaunch]=useState<Launch|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[sure,setSure]=useState(false);
 async function load(){setBusy(true);setError('');try{setLaunch(await call<Launch>({op:'launch'}));}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 async function act(body:Record<string,unknown>){setBusy(true);setError('');setMessage('');try{setMessage((await call<{message:string}>(body)).message);setSure(false);setLaunch(await call<Launch>({op:'launch'}));}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 useEffect(()=>{void load();},[]);
 if(!launch)return <section aria-label="Launch email"><h2>Launch email</h2>{error?<p role="alert">{error}</p>:<p role="status">Loading the launch email…</p>}</section>;
 const started=launch.progress.sent+launch.progress.queued+launch.progress.failed>0;
 return <section aria-label="Launch email"><h2>Launch email</h2>
  <p>Subject: <strong>{launch.subject}</strong></p>
  <iframe title="Launch email preview" sandbox="" srcDoc={launch.html} style={{width:'100%',maxWidth:600,height:720,border:'1px solid #d9d3dc',borderRadius:8,background:'#fff'}}/>
  <p>Goes to {launch.recipients} people: {launch.counts.customers} customers, {launch.counts.accounts} more account holders and {launch.counts.signups} more email sign-ups. {launch.counts.optedOut>0?launch.counts.optedOut+' who unsubscribed are left out. ':''}{launch.counts.wholesale>0?launch.counts.wholesale+' wholesale '+(launch.counts.wholesale===1?'buyer is':'buyers are')+' left out. ':''}Each person gets it once, with an unsubscribe link.</p>
  {started&&<p role="status">{launch.progress.sent} sent · {launch.progress.queued} waiting · {launch.progress.failed} not delivered{launch.state.approved?'':' · sending is stopped'}</p>}
  <p><button className="button button-dark" type="button" disabled={busy} onClick={()=>void act({op:'launch-test'})}>Send a test to me</button></p>
  {launch.owner&&!launch.state.approved&&<>{!launch.enabled&&<p>Switch the rewards program on in Settings before sending, so the email is true when it arrives.</p>}<label className="field"><span><input type="checkbox" checked={sure} disabled={busy||!launch.enabled} onChange={e=>setSure(e.target.checked)}/> I have read this email and want it sent to {launch.recipients} people.</span></label><p><button className="button button-gold" type="button" disabled={busy||!sure||!launch.enabled||!launch.recipients} onClick={()=>void act({op:'launch-approve',expectedCount:launch.recipients})}>Send to {launch.recipients} people</button></p></>}
  {launch.owner&&launch.state.approved&&<p><button className="button button-dark" type="button" disabled={busy} onClick={()=>void act({op:'launch-stop'})}>Stop sending</button></p>}
  {!launch.owner&&<p>Only an owner can send this to customers.</p>}
  {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
 </section>;
}
export function AdminRewards({initialOwner}:{initialOwner?:string}) {
 const [query,setQuery]=useState(''),[customers,setCustomers]=useState<Customer[]>([]),[ledger,setLedger]=useState<Ledger|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[points,setPoints]=useState(''),[reason,setReason]=useState(''),[key,setKey]=useState('');
 async function load(owner:string,before?:string) { setBusy(true);setError('');try{const d=await call<Ledger>({op:'ledger',owner,before});setLedger(previous=>before&&previous?.customer.id===owner?{...d,entries:[...previous.entries,...d.entries]}:d);if(!before){setPoints('');setReason('');setKey(crypto.randomUUID());}}catch(e){setError((e as Error).message);}finally{setBusy(false);} }
 useEffect(()=>{const owner=initialOwner || (typeof window!=='undefined'?new URLSearchParams(window.location.search).get('customer')||'':'');if(owner)void load(owner);},[initialOwner]);
 return <><RewardsProgram/><RewardsWholesale/><RewardsLaunchEmail/><section aria-label="Reward ledger"><h2>Reward ledger</h2><p>Balances include the complete ledger. Correct an entry with a new adjustment so the original remains visible.</p>
  <form className="form-row" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{setCustomers((await call<{customers:Customer[]}>({op:'lookup',query})).customers);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}><label className="field">Find customer<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Name or email" minLength={2} maxLength={120}/></label><button className="button button-dark" disabled={busy||query.trim().length<2}>Search customers</button></form>
  {customers.length>0&&<ul>{customers.map(c=><li key={c.id}><button className="text-button" type="button" disabled={busy} onClick={()=>void load(c.id)}>{c.name||c.email||'Customer'}{c.name&&c.email?' · '+c.email:''} · {c.balance} points</button></li>)}</ul>}
  {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}{busy&&<p role="status">Loading reward ledger…</p>}
  {ledger&&<><h3>{ledger.customer.name||'Selected customer'} · {ledger.balance.toLocaleString()} points</h3><p>{ledger.total.toLocaleString()} entries in the full ledger.</p>
  <form className="store-form" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');setMessage('');try{const d=await call<{ledger:Ledger;message:string}>({op:'adjust',owner:ledger.customer.id,points:Number(points),reason,requestKey:key,expectedBalance:ledger.balance});setLedger(d.ledger);setMessage(d.message);setPoints('');setReason('');setKey(crypto.randomUUID());}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>
   <div className="form-row"><label className="field">Adjustment in points<input type="number" min={-100000} max={100000} step={1} required value={points} onChange={e=>setPoints(e.target.value)}/></label><label className="field">Reason<input required minLength={3} maxLength={200} value={reason} onChange={e=>setReason(e.target.value)}/></label></div><p>A negative adjustment subtracts points. This does not issue a payment or refund.</p><button className="button button-dark" disabled={busy||!points||Number(points)===0||reason.trim().length<3}>Record adjustment</button><button className="text-button" type="button" disabled={busy} onClick={()=>void load(ledger.customer.id)}>Reload balance</button>
  </form><div style={{overflowX:'auto'}}><table><thead><tr><th>Date</th><th>Points</th><th>Reason</th><th>Recorded by</th></tr></thead><tbody>{ledger.entries.map(e=><tr key={e.id}><td>{new Date(e.created).toLocaleString()}</td><td>{e.points>0?'+':''}{e.points}</td><td>{e.reason}</td><td>{e.actor||'Historical entry; actor not recorded'}</td></tr>)}</tbody></table></div>{!ledger.entries.length&&<p>No reward entries.</p>}{ledger.nextCursor&&<button className="text-button" type="button" disabled={busy} onClick={()=>void load(ledger.customer.id,ledger.nextCursor!)}>Load older entries</button>}</>}
 </section></>;
}
