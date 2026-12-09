// Owner-approved ingredient reports (December 9, 2026, Website updates requests 6 to 23). Local SQLite only, no network.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {DatabaseSync}=require('node:sqlite'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,f);
global.fetch=async()=>{throw Error('External network forbidden');};
const {products}=require('../lib/catalog.ts'),testing=require('../lib/testing.ts'),batch=require('../lib/product-batch.ts');
const data=require('../lib/ingredient-reports-v1.json');
const sql=new DatabaseSync(':memory:');sql.exec('CREATE TABLE product_overrides(id INTEGER PRIMARY KEY,data TEXT); CREATE TABLE coa_original_reports(sha256 TEXT PRIMARY KEY,data TEXT,enabled INTEGER);');
const db={prepare(query){const statement=(values=[])=>({bind:(...v)=>statement(v),first:async()=>sql.prepare(query).get(...values)||null,all:async()=>({results:sql.prepare(query).all(...values)}),run:async()=>({meta:sql.prepare(query).run(...values)})});return statement();}};
// Request number -> product id, label lot and the reports shown.
const expected={6:[770,'SPR-004-2608-01',['semax']],7:[771,'SPR-005-2608-01',['selank']],8:[772,'SPR-007-2608-01',['nad']],9:[773,'SPR-001-2608-01',['bpc256']],10:[4357,'SPR-002-2608-01',['ghk254']],
 12:[768,'SPR-003-2608-01',['ghk255','bpc256','kpv']],13:[775,'SPR-009-2608-01',['pinealon','selank','dsip','melatonin']],15:[774,'SPR-010-2608-01',['mt2']],16:[769,'SPR-006-2608-01',['semax','selank']],
 18:[776,'SOF-002-2609-01',['bpc257','kpv']],19:[781,'SOF-007-2609-01',['pinealon','epitalon']],20:[852,'SOF-001-2609-01',['tesofensine']],21:[777,'SOF-003-2609-01',['ahkcu','ghk254']],22:[778,'SOF-004-2609-01',['o304']],23:[767,'SPR-008-2608-01',['pt141']]};
(async()=>{try{
 for(const d of data.documents){
  assert.match(d.url,/^https:\/\/trybiomod\.com\/certificates\/ingredients\/[a-z0-9.-]+\.pdf$/);assert.equal(d.url,'https://trybiomod.com/certificates/ingredients/'+d.filename);
  assert.equal(createHash('sha256').update(fs.readFileSync(path.join(root,'public/certificates/ingredients',d.filename))).digest('hex'),d.sha256,d.filename+' is the unchanged original');
  assert(Number(d.purity.match(/[\d.]+/)[0])>=98,d.filename+' meets the 98% label claim');
 }
 assert.deepEqual(fs.readdirSync(path.join(root,'public/certificates/ingredients')).sort(),data.documents.map(d=>d.filename).sort(),'every hosted ingredient file is recorded');
 // lib/testing.ts imports this file and client components import lib/testing.ts, so the whole file is in the scripts every
 // visitor loads. It lists only the reports that are shown. A report attached to a request and not shown is recorded on
 // that request in Website updates, never here.
 assert.deepEqual(Object.keys(data).sort(),['approval','associations','documents','recorded_on','schema_version'],'the shipped record holds the shown reports only');
 for(const purity of JSON.stringify(data).match(/"purity":"[^"]*"/g)||[])assert(Number(purity.match(/[\d.]+/)[0])>=98,'every purity in the shipped record meets the 98% label claim');
 assert(/^\/certificates\/ingredients\/\*\n\s+X-Robots-Tag: noindex, nofollow/m.test(fs.readFileSync(path.join(root,'public/_headers'),'utf8')),'ingredient reports stay out of search');
 assert.equal(data.associations.length,Object.keys(expected).length);
 const resolved=await batch.resolveProductBatches(db,products);
 for(const [request,[id,lot,ids]] of Object.entries(expected)){
  const a=data.associations.find(x=>x.request===Number(request));assert(a,'request '+request);assert.equal(a.product_id,id);assert.equal(a.product_lot,lot);
  const product=products.find(p=>p.id===id);assert(product,'product '+id);
  for(const record of [testing.batchFor(id),resolved.find(p=>p.id===id).resolvedBatch]){
   assert.equal(record.product_lot,lot,product.name+' label lot');
   assert.deepEqual(testing.ingredientReportsFor(record).map(d=>d.document_id),ids.map(i=>'ingredient-'+i),product.name+' shows its approved reports');
   assert.equal(testing.batchStatus(record),'pending',product.name+': an ingredient report is never the lot report');
   assert.equal(testing.matchingCertificateFor(record),undefined);
   assert.equal(testing.batchStatusLabel(record),'Ingredient lab reports available');
   // Another lot, product or identity fails closed.
   assert.deepEqual(testing.ingredientReportsFor({...record,product_lot:'FIXTURE-OTHER-LOT'}),[]);
   assert.deepEqual(testing.ingredientReportsFor({...record,product_slug:'another-product'}),[]);
   assert.equal(testing.batchStatusLabel({...record,product_lot:'FIXTURE-OTHER-LOT'}),'Update in progress');
  }
 }
 // A stored lot change in inventory hides them on the server-resolved record too.
 sql.prepare('INSERT INTO product_overrides(id,data) VALUES(?,?)').run(770,JSON.stringify({batch:{lot:'SPR-004-2612-01',reportRef:null,coaAvailable:false}}));
 const changed=(await batch.resolveProductBatches(db,[products.find(p=>p.id===770)]))[0].resolvedBatch;assert.equal(changed.product_lot,'SPR-004-2612-01');assert.deepEqual(testing.ingredientReportsFor(changed),[]);
 // Products with a lot report or a printed COA never show ingredient reports.
 for(const id of [763,765,744]){const r=testing.batchFor(id);if(r)assert.deepEqual(testing.ingredientReportsFor(r),[]);}
 console.log('PASS: '+data.associations.length+' owner-approved products show '+data.documents.length+' unchanged ingredient reports for their exact label lot only, all at 98% or better, noindex, never counted as a lot report. Isolated SQLite, no network.');
}finally{sql.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
