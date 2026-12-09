'use client';
import { ProductImage } from './product-image';
import { useState } from 'react';
import { ArrowUpRight, Search, ChevronDown } from 'lucide-react';
import styles from './testing.module.css';
import { batchRecordsFor, batchStatus, batchStatusLabel, byReportFirst, statusLabels } from '@/lib/testing';
import { batchMatchesSearch } from '@/lib/batch-search';
import { compound } from '@/lib/catalog';
import { publishedReferenceFor } from '@/lib/compound-reference';
import { useStore } from './provider';
import { Choice, Blank } from './primitives';
import { BatchDetails } from './batch-record';
export function Testing({product='',lot=''}:{product?:string;lot?:string}){
 const {store,ready,loadError,refresh}=useStore();const [q,setQ]=useState('');const [selected,setSelected]=useState(product||'all');const [status,setStatus]=useState('all');
 // Lots resolved by the server for this page, or by the last good read, stay on
 // the page when a later cart or account read fails. With no resolved lot the
 // page still fails closed and never falls back to source documents.
 const resolvedLots=store.products.some(product=>product.resolvedBatch);
 const currentRecords=resolvedLots||(ready&&!loadError);
 const batchRecords=currentRecords?batchRecordsFor(store.products):[];
 if(!currentRecords)return <><div className="page-heading"><h1>Batch documents</h1></div><p role={loadError?'alert':'status'}>{loadError||'Loading current product lots…'}</p>{loadError&&<button className="button button-dark" onClick={()=>void refresh().catch(()=>{})}>Retry batch documents</button>}</>;
 const inStatus=(r:any,v:string)=>v==='all'||(v==='reported'?batchStatus(r)!=='pending':batchStatus(r)===v);
 const rows=batchRecords.filter(r=>(selected==='all'||String(r.product_id)===selected)&&(!lot||r.record_id===lot||r.product_lot===lot)&&inStatus(r,status)&&batchMatchesSearch(r,store.products.find(p=>p.id===r.product_id),q)).sort(byReportFirst);
 return <><section className="testing-hero"><div className="testing-hero-copy"><h1>Batch documents</h1><p className="testing-lot-line">The lot on your vial. The report behind it.</p><p className="testing-lot-note">Every BioMod vial is printed with a lot number. Search it below to open the lab report for that batch.</p><a className="editorial-link" href="/quality-standard">Understand the tests <ArrowUpRight size={18}/></a></div><img src="/brand/testing-vial-v1.webp" alt="" width={359} height={600} loading="eager" decoding="async"/></section><div className="testing-toolbar"><div className="record-search"><Search size={19}/><input aria-label="Search testing records" value={q} onChange={e=>setQ(e.target.value)} maxLength={200} placeholder="Product, compound, lot, SKU or report"/></div><Choice label="Filter testing by product" value={selected} onChange={setSelected} options={[["all","All products"],...batchRecords.map(r=>[String(r.product_id),r.product_name] as [string,string]).sort((a,b)=>a[1].localeCompare(b[1]))]}/><Choice label="Document availability" value={status} onChange={setStatus} options={[["all","All records"],["reported","With lab report"],["matched","Lab report online"],["on-request","Printed COA in the box"]]}/></div><div className="record-results"><p aria-live="polite">{rows.length} product {rows.length===1?'record':'records'}</p>{(q||status!=='all'||selected!=='all'||lot)&&<a href="/testing">Clear all filters</a>}</div>{!rows.length?<Blank title="No batch records found.">Try another product or lot number.</Blank>:<div className="batch-records">{rows.map(r=>{const p=store.products.find(p=>p.id===r.product_id);return <details key={r.record_id} open={Boolean(product||lot)} className={styles.record}><summary className={"batch-record-trigger "+styles.trigger}><span className="batch-product">{p&&<ProductImage product={p} alt="" width={65} height={65}/>}<span><strong>{r.product_name}</strong><small>{p?compound(p):r.public_identity}</small></span></span><span className="batch-listed-lot"><small>Lot</small>{r.product_lot||statusLabels.pending}</span><span className={'batch-status '+batchStatus(r)}>{batchStatusLabel(r)}</span><ChevronDown size={18} aria-hidden="true"/></summary><div className={styles.content}><BatchDetails record={r}/><a className="editorial-link" href={'/product/'+r.product_slug}>View product <ArrowUpRight size={16}/></a>{(c=>c&&<a className="editorial-link" href={'/compounds/'+c.slug}>{c.name} reference data <ArrowUpRight size={16}/></a>)(publishedReferenceFor(r.product_slug))}</div></details>})}</div>}<p className="testing-footnote">Every report here is the laboratory's original document. Lab reports match the lot printed on the label; ingredient lab reports cover the ingredients of a spray or softgel and print the laboratory's own batch. Open the PDF for the full methods and results.</p></>;
}
