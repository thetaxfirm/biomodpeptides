// Label-lot original reports: exact lot, hosted bytes and server projection. Local SQLite only, no network.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {DatabaseSync}=require('node:sqlite'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,f);
global.fetch=async()=>{throw Error('External network forbidden');};
const {products}=require('../lib/catalog.ts'),testing=require('../lib/testing.ts'),batch=require('../lib/product-batch.ts');
const reconciliations=require('../lib/coas-reconciliations-v1.json');
const sql=new DatabaseSync(':memory:');sql.exec('CREATE TABLE product_overrides(id INTEGER PRIMARY KEY,data TEXT); CREATE TABLE coa_original_reports(sha256 TEXT PRIMARY KEY,data TEXT,enabled INTEGER);');
const db={prepare(query){const statement=(values=[])=>({bind:(...v)=>statement(v),first:async()=>sql.prepare(query).get(...values)||null,all:async()=>({results:sql.prepare(query).all(...values)}),run:async()=>({meta:sql.prepare(query).run(...values)})});return statement();}};
// The lot printed on each vial label, the Vanguard report for that lot, and its reported values.
const expected={
 763:['501-10-0001','V260304-6 020','>99.80% + 0.18%','4.94 mg; 5.08 mg'],
 765:['503-80-0001','V260304-6 022','>99.50% + 0.18%','47.55 mg; 11.48 mg; 10.45 mg; 10.99 mg'],
 752:['405-500-0001','V260304-6 009','>99.80%; 98.02%','643 mg'],
 759:['407-50-0001','BIOM2604200371','99.49%','51.78 mg'],
 755:['301-10-0001','BIOM2604200372','99.92%','11.52 mg'],
};
// Owner decision December 1, 2026: the store manager runs lab reports. These reports print the
// laboratory's own batch; the manager confirmed each batch is the vial lot. [vial lot, printed batch, report, purity, assay]
const confirmed={
 783:['704-50-0001','AMINO-50-159-26','19Nov2026-03','99.1%','48.7 mg'],
 785:['LYO-028-2608-02','001-b','COA-2026-956699','99.38%','10.3 mg'],
 788:['LYO-029-2608-01','001-R','COA-2026-956700','99.18%','10.57 mg'],
 5026:['705-05-0001','SLU-5-205-26','19Nov2026-13','99.3%','4.7 mg'],
};
(async()=>{try{
 assert.equal(testing.normalizedStrength('5 mg/5 mg'),'10mg');assert.equal(testing.normalizedStrength('50mg / vial'),'50mg');assert.equal(testing.normalizedStrength('80 mg'),'80mg');assert.equal(testing.normalizedStrength('5 mg/5 mL'),'5mg/5ml','Only same-unit blends are totalled');
 const resolved=await batch.resolveProductBatches(db,products);
 for(const [id,[lot,reportId,purity,assay]] of Object.entries(expected)){
  const product=products.find(p=>p.id===Number(id)),source=testing.batchFor(product.id),doc=testing.matchingCertificateFor(source);
  assert(doc,product.name+': source record has its label-lot report');
  assert.equal(source.product_lot,lot);assert.equal(doc.batch_number,lot);assert.equal(doc.report_id,reportId);
  assert.equal(testing.reportedResult(doc,'purity'),purity);assert.equal(testing.reportedResult(doc,'assay'),assay);
  const sterility=doc.results.filter(r=>r.kind==='sterility');assert(sterility.every(r=>r.result==='Pass - No Growth Detected'),product.name+': any sterility result shown is the passing retest version');
  // Owner rule: the label claims 98% or better, so every published purity meets it.
  for(const r of doc.results.filter(r=>r.kind==='purity'))assert(Number(r.result.match(/[\d.]+/)[0])>=98,product.name+': purity '+r.result+' meets the label');
  assert(!doc.results.some(r=>/fail/i.test(r.result)),product.name+': no failing result is published');
  const file=path.join(root,'public/certificates',doc.filename);
  assert.equal(doc.url,'https://trybiomod.com/certificates/'+doc.filename);
  assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'),doc.sha256,product.name+': hosted PDF is the unchanged original');
  const live=resolved.find(p=>p.id===product.id).resolvedBatch;
  assert.equal(live.coa_available,true);assert.equal(live.lot_match,'matches');assert.equal(live.product_lot,lot);assert.equal(live.certificate_lot,lot);
  assert.equal(live.coa_pdf_url,doc.url);assert.equal(live.certificate.report_id,reportId);assert.equal(testing.batchStatus(live),'matched');
 }
 for(const [id,[lot,printed,reportId,purity,assay]] of Object.entries(confirmed)){
  const product=products.find(p=>p.id===Number(id)),source=testing.batchFor(product.id),doc=testing.matchingCertificateFor(source);
  assert(doc,product.name+': manager-confirmed report is attached');
  // The record never restates the printed batch as the vial lot: both are kept, with who confirmed the link.
  assert.equal(source.product_lot,lot);assert.equal(doc.batch_number,printed);assert.equal(source.certificate_lot,printed);assert.equal(source.confirmed_label_lot,lot);assert.equal(doc.report_id,reportId);
  assert(source.certificate_source_note.includes('lab batch '+printed)&&source.certificate_source_note.includes('store manager confirmed')&&source.certificate_source_note.includes(lot));
  assert.equal(testing.reportedResult(doc,'purity'),purity);assert.equal(testing.reportedResult(doc,'assay'),assay);
  for(const r of doc.results.filter(r=>r.kind==='purity'))assert(Number(r.result.match(/[\d.]+/)[0])>=98,product.name+': purity meets the label');
  assert(!doc.results.some(r=>/fail/i.test(r.result)||/fail/i.test(r.status||'')),product.name+': no failing result is published');
  assert.equal(createHash('sha256').update(fs.readFileSync(path.join(root,'public/certificates',doc.filename))).digest('hex'),doc.sha256,product.name+': hosted PDF is the unchanged original');
  assert.equal(doc.document_id,'coa-'+doc.sha256.slice(0,12));
  const live=resolved.find(p=>p.id===product.id).resolvedBatch;
  assert.equal(live.coa_available,true);assert.equal(live.lot_match,'matches');assert.equal(live.product_lot,lot);assert.equal(live.certificate_lot,printed);assert.equal(live.confirmed_label_lot,lot);
  assert.equal(live.coa_pdf_url,doc.url);assert.equal(testing.batchStatus(live),'matched');assert(live.certificate_source_note.includes('store manager confirmed'));
  // The confirmation covers that vial lot and that report only. A new lot, or another report with the same batch text, is not covered.
  assert.equal(testing.reportCoversLot(source,doc,'OTHER-LOT'),false);assert.equal(testing.reportCoversLot(source,{...doc,document_id:'coa-other'},lot),false);assert.equal(testing.reportCoversLot({...source,confirmed_label_lot:undefined},doc,lot),false);
 }
 // A lot whose only Vanguard report failed stays pending; nothing is borrowed from another lot.
 for(const slug of ['kpv-10mg','mots-c-40mg','wolverine-20mg']){
  const product=products.find(p=>p.slug===slug);if(!product)continue;
  const live=resolved.find(p=>p.id===product.id).resolvedBatch;assert.equal(live.coa_available,false,slug);assert.equal(live.document_id,null,slug);
 }
 // A changed lot, identity or strength fails closed for every new association.
 for(const id of [...Object.keys(expected),...Object.keys(confirmed)]){
  const product=products.find(p=>p.id===Number(id));
  for(const changed of [{...product,sizes:['999mg']},{...product,identity:'Synthetic different identity'}]){const r=(await batch.resolveProductBatches(db,[changed]))[0].resolvedBatch;assert.equal(r.coa_available,false);assert.equal(r.certificate,undefined);}
  sql.prepare('INSERT INTO product_overrides(id,data) VALUES(?,?)').run(product.id,JSON.stringify({batch:{lot:'FIXTURE-OTHER-LOT',reportRef:null,coaAvailable:false}}));
  const r=(await batch.resolveProductBatches(db,[product]))[0].resolvedBatch;assert.equal(r.product_lot,'FIXTURE-OTHER-LOT');assert.equal(r.coa_available,false);assert.equal(r.document_id,null);
  sql.prepare('DELETE FROM product_overrides WHERE id=?').run(product.id);
 }
 assert.equal(reconciliations.reconciliations.length,9);assert.equal(reconciliations.reconciliations.filter(r=>r.confirmed_report_lot).length,4);
 const counts={};for(const p of resolved){const s=testing.batchStatus(p.resolvedBatch);counts[s]=(counts[s]||0)+1;}
 assert.equal(counts.matched,23,'19 printed-lot reports plus four manager-confirmed reports');
 console.log('PASS: four manager-confirmed lab-batch reports publish with both the printed batch and the vial lot shown. Run & Gun, KLOW, NAD+, Epitalon and Tesamorelin publish the unchanged original report for the exact label lot through the server resolver; failed or missing lots stay pending; lot, identity and strength changes fail closed. Isolated SQLite, no network.');
}finally{sql.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
