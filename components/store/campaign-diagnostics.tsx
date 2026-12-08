'use client';
import { useEffect, useState } from 'react';
import type { CampaignReport } from '@/lib/campaign-report';
import type { CampaignConversion } from '@/lib/campaign-conversions';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import styles from './traffic-diagnostics.module.css';
const names:Record<CampaignConversion,string>={contact:'Saved inquiries',email_signup:'New email signups',checkout_contact:'Checkout contacts',registration_request:'Registration requests'};
const when=(value:number)=>new Date(value).toLocaleString('en-US',{timeZone:'America/Los_Angeles'});
export function CampaignDiagnostics() {
  const [days,setDays]=useState('14'),[revision,setRevision]=useState(0);
  const [result,setResult]=useState<{key:string;report?:CampaignReport;error?:string}|null>(null);
  const key=days+':'+revision, visible=result?.key===key?result:null, report=visible?.report;
  useEffect(()=>{
    const controller=new AbortController();let active=true;
    fetch('/api/metrics/campaign-report?days='+days+'&timeZone=America%2FLos_Angeles',{cache:'no-store',credentials:'same-origin',signal:controller.signal})
      .then(async r=>{if(!r.ok)throw Error('Campaign totals are unavailable.');return await r.json() as CampaignReport;})
      .then(value=>{if(active)setResult({key,report:value});})
      .catch(()=>{if(active)setResult({key,error:'Campaign totals are unavailable. Please retry; unavailable data is not zero.'});});
    return()=>{active=false;controller.abort();};
  },[days,revision,key]);
  function download() {
    if(!report)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='biomod-campaign-aggregates-'+new Date(report.asOf).toISOString().slice(0,10)+'.json';a.click();URL.revokeObjectURL(url);
  }
  return <section className={styles.report} aria-labelledby="campaign-diagnostics-title">
    <h2 id="campaign-diagnostics-title">Campaign outcomes</h2>
    <p>Approved social campaign labels attached to submitted forms and new orders. These are recorded actions, not qualified leads or unique people.</p>
    <div className={styles.toolbar}>
      <label className={styles.period}>Campaign period<select value={days} onChange={e=>setDays(e.target.value)}><option value="1">Today so far</option><option value="7">7 days including today</option><option value="14">14 days including today</option><option value="30">30 days including today</option><option value="90">90 days including today</option></select></label>
      <button type="button" className="button button-dark" disabled={!visible} onClick={()=>setRevision(n=>n+1)}>Refresh campaign totals</button>
      <button type="button" className="button" disabled={!report} onClick={download}>Download aggregate data</button>
    </div>
    {!visible&&<p role="status">Loading campaign outcomes…</p>}
    {visible?.error&&<p role="alert">{visible.error}</p>}
    {report&&<>
      <p>{when(report.window.start)} through {when(report.window.end-1)}, America/Los_Angeles. Today is provisional. Attribution collection began {when(report.coverageStartedAt)}; earlier attribution is unavailable.</p>
      <h3>Submitted actions</h3>
      {report.conversions.length?<Table><TableHeader><TableRow><TableHead>Campaign post</TableHead><TableHead>Source / placement</TableHead><TableHead>Action</TableHead><TableHead>Records</TableHead></TableRow></TableHeader><TableBody>{report.conversions.map(r=><TableRow key={[r.content,r.source,r.medium,r.kind].join(':')}><TableCell>{r.content}</TableCell><TableCell>{r.source} / {r.medium}</TableCell><TableCell>{names[r.kind]}</TableCell><TableCell className={styles.number}>{r.records}</TableCell></TableRow>)}</TableBody></Table>:<p>No attributed submissions recorded in this period since collection began. This does not establish zero leads.</p>}
      <h3>Orders created in this period</h3>
      {report.orders.length?<Table><TableHeader><TableRow><TableHead>Campaign post / source</TableHead><TableHead>Environment</TableHead><TableHead>Created</TableHead><TableHead>Confirmed paid</TableHead><TableHead>Gross recorded</TableHead><TableHead>Paid status missing proof</TableHead></TableRow></TableHeader><TableBody>{report.orders.map(r=><TableRow key={[r.content,r.source,r.medium,r.environment].join(':')}><TableCell>{r.content}<br/>{r.source} / {r.medium}</TableCell><TableCell>{r.environment}</TableCell><TableCell className={styles.number}>{r.ordersCreated}</TableCell><TableCell className={styles.number}>{r.confirmedPaid}</TableCell><TableCell className={styles.number}>{(r.grossRecordedCents/100).toLocaleString('en-US',{style:'currency',currency:'USD'})}</TableCell><TableCell className={styles.number}>{r.missingPaymentEvidence}</TableCell></TableRow>)}</TableBody></Table>:<p>No orders were created in this period.</p>}
      <details className={styles.detail}><summary>Coverage and definitions</summary><ul className={styles.limitations}>{report.limitations.map(s=><li key={s}>{s}</li>)}</ul></details>
    </>}
  </section>;
}
