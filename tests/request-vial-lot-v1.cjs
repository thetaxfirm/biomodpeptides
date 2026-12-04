// Staff correct the vial lot recorded on a request. Real SQLite, synthetic records, no network and no email.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {DatabaseSync}=require('node:sqlite'),{randomUUID}=require('node:crypto');
const root=path.resolve(__dirname,'..');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,f);
let fetches=0;global.fetch=async()=>{fetches++;throw Error('Live I/O forbidden');};
const cases=require('../lib/request-cases.ts'),replies=require('../lib/request-replies.ts'),forward=require('../lib/request-forward.ts'),delivery=require('../lib/coa-delivery.ts'),originals=require('./fixtures/coa-originals-v1.cjs').reports;
(async()=>{
 const sql=new DatabaseSync(':memory:');for(const n of fs.readdirSync(path.join(root,'drizzle')).filter(n=>n.endsWith('.sql')).sort())sql.exec(fs.readFileSync(path.join(root,'drizzle',n),'utf8'));
 const db={prepare(q){const st=(v=[])=>({_sql:q,bind:(...n)=>st(n),first:async()=>sql.prepare(q).get(...v)||null,all:async()=>({results:sql.prepare(q).all(...v)}),_execute(){const s=sql.prepare(q);if(s.columns().length){const results=s.all(...v);return {results,success:true,meta:{changes:sql.prepare('SELECT changes() n').get().n}};}return {results:[],success:true,meta:s.run(...v)};},async run(){return this._execute();}});return st();},async batch(list){sql.exec('BEGIN');try{const out=list.map(s=>s._execute());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const env={DB:db},support={email:'support@example.invalid',role:'support'},owner={email:'owner@example.invalid',role:'owner'};
 for(const report of originals)sql.prepare('INSERT INTO coa_original_reports(sha256,data,enabled) VALUES(?,?,1)').run(report.sha256,JSON.stringify(report));
 const [typed,real]=originals;assert.notEqual(delivery.lotComparisonKey(typed.lot),delivery.lotComparisonKey(real.lot),'The fixture needs two different lots');
 const request=(data={})=>{const id=randomUUID();sql.prepare('INSERT INTO requests(id,owner,kind,data,created) VALUES(?,NULL,?,?,?)').run(id,'contact',JSON.stringify({name:'Synthetic Customer',email:'vial-lot@example.invalid',subject:'Re: Your COA',message:'My bottle says something else.',...data}),Date.now());return id;};
 const dataOf=id=>JSON.parse(sql.prepare('SELECT data FROM requests WHERE id=?').get(id).data);
 const inspect=(requestId,coaSha256)=>replies.previewReplyAttachments(env,{requestId,expectedRevision:null,coaSha256},support);

 // The customer typed one lot; their vial is another. The report rule stops the wrong pairing, as before.
 const id=request({labelLot:typed.lot});
 let preview=await inspect(id,real.sha256);assert.equal(preview.coa.state,'needs_review');assert.equal(preview.coa.reason,delivery.labelLotMismatch(typed.lot,real.lot));

 // Who may change it, and what is accepted.
 await assert.rejects(()=>cases.setRequestVialLot(env,{requestId:id,labelLot:real.lot,expectedLot:typed.lot},{email:'f@example.invalid',role:'fulfillment'}),e=>e.status===403);
 await assert.rejects(()=>cases.setRequestVialLot(env,{requestId:id,labelLot:real.lot,expectedLot:typed.lot},{email:'c@example.invalid',role:'catalog'}),e=>e.status===403);
 await assert.rejects(()=>cases.setRequestVialLot(env,{requestId:'not-a-request',labelLot:real.lot,expectedLot:typed.lot},support),e=>e.status===400);
 await assert.rejects(()=>cases.setRequestVialLot(env,{requestId:randomUUID(),labelLot:real.lot,expectedLot:null},support),e=>e.status===404);
 await assert.rejects(()=>cases.setRequestVialLot(env,{requestId:id,labelLot:'102/20/0001',expectedLot:typed.lot},support),e=>e.status===400,'A malformed lot is refused');
 await assert.rejects(()=>cases.setRequestVialLot(env,{requestId:id,labelLot:real.lot,expectedLot:'SOMETHING-ELSE'},support),e=>e.status===409,'A stale screen cannot overwrite a newer lot');
 assert.equal(dataOf(id).labelLot,typed.lot,'Refused changes leave the request untouched');assert.equal(dataOf(id).labelLotChanges,undefined);

 // Support corrects the lot: the same report now attaches, the change is attributed, the customer's words are untouched.
 const saved=await cases.setRequestVialLot(env,{requestId:id,labelLot:' lot: '+real.lot.toLowerCase()+' ',expectedLot:typed.lot},support);
 assert.equal(saved.labelLot,delivery.normalizeLot(real.lot));const after=dataOf(id);
 assert.equal(after.labelLot,delivery.normalizeLot(real.lot));assert.equal(after.message,'My bottle says something else.');assert.equal(after.email,'vial-lot@example.invalid');
 assert.equal(after.labelLotChanges.length,1);assert.deepEqual({from:after.labelLotChanges[0].from,to:after.labelLotChanges[0].to,by:after.labelLotChanges[0].by},{from:typed.lot,to:delivery.normalizeLot(real.lot),by:support.email});
 preview=await inspect(id,real.sha256);assert.equal(preview.coa.state,'matched','The corrected lot lets its own report attach');assert.equal(preview.coa.lot,real.lot);
 preview=await inspect(id,typed.sha256);assert.equal(preview.coa.state,'needs_review','The rule still refuses a report for any other lot');
 const event=sql.prepare("SELECT actor,actor_type,action FROM change_events WHERE entity_type='request' AND entity_id=? AND action='request.vial_lot'").get(id);
 assert.deepEqual({...event},{actor:support.email,actor_type:'staff',action:'request.vial_lot'},'The change is in the shared history under the staff member');
 const activity=(await forward.activityFor(env,[id]))[id]||[];assert.ok(activity.some(a=>a.text===`Vial lot changed from ${typed.lot} to ${delivery.normalizeLot(real.lot)} by ${support.email}`),'The desk Activity shows the correction');

 // Saving the same lot is a no-op; removing it and adding it again both work and are recorded.
 await cases.setRequestVialLot(env,{requestId:id,labelLot:real.lot,expectedLot:after.labelLot},support);assert.equal(dataOf(id).labelLotChanges.length,1);
 const cleared=await cases.setRequestVialLot(env,{requestId:id,labelLot:null,expectedLot:after.labelLot},owner);assert.equal(cleared.labelLot,null);assert.equal('labelLot' in dataOf(id),false);
 await cases.setRequestVialLot(env,{requestId:id,labelLot:typed.lot,expectedLot:null},support);assert.equal(dataOf(id).labelLot,delivery.normalizeLot(typed.lot));assert.equal(dataOf(id).labelLotChanges.length,3);

 // A reply that is going out is never changed underneath; a deleted request must be restored first.
 const busy=request({labelLot:typed.lot});await replies.prepareRequestReply(env,{requestId:busy,mode:'staff',body:'Could you confirm the lot printed on your vial?',expectedRevision:null,coaSha256:''},support);
 sql.prepare("UPDATE request_reply_drafts SET status='sending' WHERE request_id=?").run(busy);
 await assert.rejects(()=>cases.setRequestVialLot(env,{requestId:busy,labelLot:real.lot,expectedLot:typed.lot},support),e=>e.status===409&&/sending/.test(e.message));
 const gone=request({labelLot:typed.lot});sql.prepare("UPDATE requests SET status='deleted' WHERE id=?").run(gone);
 await assert.rejects(()=>cases.setRequestVialLot(env,{requestId:gone,labelLot:real.lot,expectedLot:typed.lot},support),e=>e.status===409);

 // End to end: after the correction support sends the right report; nothing was sent by the correction itself.
 const flow=request({labelLot:typed.lot,subject:'COA request: synthetic vial'});
 await assert.rejects(()=>replies.prepareRequestReply(env,{requestId:flow,mode:'staff',body:'Thank you for your request.',expectedRevision:null,coaSha256:real.sha256,send:true},support),e=>e.status===409,'Before the correction the send is refused');
 assert.equal(sql.prepare('SELECT count(*) n FROM request_reply_drafts WHERE request_id=?').get(flow).n,0);
 await cases.setRequestVialLot(env,{requestId:flow,labelLot:real.lot,expectedLot:typed.lot},support);
 assert.equal(sql.prepare('SELECT count(*) n FROM request_reply_messages WHERE request_id=?').get(flow).n,0,'Correcting the lot sends nothing');
 const body=require('../lib/reply-composer.ts').preparedCoaReply({...real});
 const sent=await replies.prepareRequestReply(env,{requestId:flow,mode:'staff',body,expectedRevision:null,coaSha256:real.sha256,send:true},support);
 assert.equal(sent.coa.state,'matched');assert.equal(sent.coa.sha256,real.sha256);assert.equal(sent.approvedBy,support.email);
 assert.equal(fetches,0);
 // The desk control: shows the recorded lot, offers the chosen report's lot as a one-click correction, and never
 // offers a lot that is already the recorded one.
 {const Module=require('node:module'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
  const load=(file)=>{const f=path.join(root,file),m=new Module(f,module);m.filename=f;m.paths=Module._nodeModulePaths(root);m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);return m.exports;};
  const f=path.join(root,'components/store/request-inbox.tsx'),m=new Module(f,module);m.filename=f;m.paths=Module._nodeModulePaths(root);
  m.require=id=>{if(id==='@/lib/customer-context')return load('lib/customer-context.ts');if(id==='@/lib/owner-referral')return load('lib/owner-referral.ts');if(id==='@/lib/reply-composer')return load('lib/reply-composer.ts');if(id==='@/lib/request-issues')return load('lib/request-issues.ts');if(id==='./request-work-editor')return {RequestWorkEditor:()=>null};if(id==='./customer-orders')return {CustomerOrders:()=>null};if(id==='react'||id==='react/jsx-runtime')return require(id);if(id.endsWith('.module.css'))return {__esModule:true,default:new Proxy({},{get:(_,key)=>String(key)})};throw Error('Unexpected dependency: '+id);};
  m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
  const {VialLotEditor}=m.exports,html=props=>renderToStaticMarkup(React.createElement(VialLotEditor,{disabled:false,onSave:async()=>{},suggestions:[],...props})).replace(/<[^>]+>/g,' ').replace(/&#x27;|’/g,"'").replace(/\s+/g,' ').trim();
  assert.equal(html({lot:'102-30-0001'}),"Lot on the customer's vial: 102-30-0001 Change lot");
  assert.equal(html({lot:null}),'No vial lot recorded for this request. Add lot');
  assert.equal(html({lot:'102-30-0001',suggestions:[{lot:'102-20-0001',label:'HEAT-R 20mg'},{lot:'102200001',label:'HEAT-R 20mg'},{lot:'102300001',label:'HEAT-R 30mg'}]}),"Lot on the customer's vial: 102-30-0001 Change lot The customer's vial is HEAT-R 20mg, lot 102-20-0001. Correct the request");
  assert.match(fs.readFileSync(path.join(root,'components/store/admin.tsx'),'utf8'),/onSetLot=\{deskApi\.lot\}/,'The desk is given the lot action');
  assert.match(fs.readFileSync(path.join(root,'lib/store-api/admin-write.ts'),'utf8'),/'admin-request-lot': 'requests:write'/,'The action needs the desk permission, not owner-only');}
 console.log('PASS: support corrects a request\'s vial lot (validated, attributed, conflict-safe); the lot rule itself is unchanged and the corrected lot\'s report then attaches and sends; the desk control renders its states. Isolated SQLite, no email.');
})().catch(e=>{console.error(e);process.exitCode=1;});
