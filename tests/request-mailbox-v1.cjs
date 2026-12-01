// Email sent straight to the store mailbox becomes a reply-desk request (owner rule, Dec 1 2026).
// Real SQLite with every migration; synthetic records; the mail provider is intercepted.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {DatabaseSync}=require('node:sqlite');
const root=path.resolve(__dirname,'..');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,f);
const sends=[];global.fetch=async(url,init)=>{assert.equal(url,'https://api.resend.com/emails');sends.push(JSON.parse(init.body));return Response.json({id:'11111111-1111-4111-8111-111111111111'});};
const replies=require('../lib/request-replies.ts');
(async()=>{
 const sql=new DatabaseSync(':memory:');for(const n of fs.readdirSync(path.join(root,'drizzle')).filter(n=>n.endsWith('.sql')).sort())sql.exec(fs.readFileSync(path.join(root,'drizzle',n),'utf8'));
 const db={prepare(q){const st=(v=[])=>({_sql:q,bind:(...n)=>st(n),first:async()=>sql.prepare(q).get(...v)||null,all:async()=>({results:sql.prepare(q).all(...v)}),_execute(){const s=sql.prepare(q);if(s.columns().length){const results=s.all(...v);return {results,success:true,meta:{changes:sql.prepare('SELECT changes() n').get().n}};}return {results:[],success:true,meta:s.run(...v)};},async run(){return this._execute();}});return st();},async batch(list){sql.exec('BEGIN');try{const out=list.map(s=>s._execute());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const env={DB:db,RESEND_API_KEY:'isolated-fixture',ORDER_EMAIL_FROM:'Fixture <sender@example.invalid>'};
 sql.prepare("INSERT INTO settings(key,value) VALUES('coa_delivery_v1',?)").run(JSON.stringify({enabled:true,replyTo:'contact@trybiomod.com',notifyTo:'support@example.invalid'}));
 const now=Date.now(),send=messages=>replies.handleReplyBridge(env,{action:'mailbox_inquiries',messages});
 const mail=(o={})=>({account:'contact@trybiomod.com',messageId:'m1',threadId:'t1',from:'Buyer@Example.invalid',name:'Synthetic Buyer',subject:'Re: Your COA: Fixture 30mg / lot QA-1',body:'My bottle says 20mg. Is this a misprint?\n\nOn Nov 30, 2026, at 5:52 PM, Fixture Care <contact@trybiomod.com> wrote:\n> Here is the original Certificate',receivedAt:now-60000,...o});
 const all=()=>sql.prepare("SELECT * FROM requests WHERE kind='contact' ORDER BY created,id").all().map(r=>({...r,data:JSON.parse(r.data)}));

 // A customer email opens one desk request with only the customer's own words, and alerts staff once.
 let r=await send([mail()]);assert.deepEqual(r,{ok:true,saved:1,joined:0});
 let rows=all();assert.equal(rows.length,1);assert.equal(rows[0].status,'new');assert.match(rows[0].id,/^[a-f0-9-]{36}$/);
 assert.deepEqual({...rows[0].data,receivedAt:0},{name:'Synthetic Buyer',email:'buyer@example.invalid',subject:'Re: Your COA: Fixture 30mg / lot QA-1',message:'My bottle says 20mg. Is this a misprint?',origin:'mailbox',receivedAt:0,mailbox:{account:'contact@trybiomod.com',threadId:'t1',messageIds:['m1']}});
 assert.equal(sends.length,1);assert.deepEqual(sends[0].to,['support@example.invalid']);assert(!JSON.stringify(sends[0]).includes('misprint'),'The staff alert never copies the customer message');
 assert(!sends.some(s=>s.to.includes('buyer@example.invalid')),'The customer is emailed nothing');
 // The same email again changes nothing.
 r=await send([mail()]);assert.deepEqual(r,{ok:true,saved:0,joined:0});assert.equal(all().length,1);assert.equal(sends.length,1);
 // A second email in the same conversation joins the waiting request; repeats do not stack.
 r=await send([mail({messageId:'m2',body:'Any update?',receivedAt:now-30000})]);assert.deepEqual(r,{ok:true,saved:0,joined:1});
 rows=all();assert.equal(rows.length,1);assert.match(rows[0].data.message,/^My bottle says 20mg\. Is this a misprint\?\n\nLater email, \d{4}-\d\d-\d\d \d\d:\d\d UTC:\nAny update\?$/);assert.deepEqual(rows[0].data.mailbox.messageIds,['m1','m2']);
 r=await send([mail({messageId:'m2',body:'Any update?'})]);assert.deepEqual(r,{ok:true,saved:0,joined:0});assert.equal(sends.length,1);
 // Once that request is answered, a later email in the same conversation opens a new request.
 sql.prepare("UPDATE requests SET status='resolved'").run();
 r=await send([mail({messageId:'m3',body:'One more question about storage.'})]);assert.equal(r.saved,1);assert.equal(all().length,2);assert.equal(sends.length,2);
 // A conversation the desk already holds is left to the follow-up import.
 const held=all()[0];
 sql.prepare("INSERT INTO request_reply_drafts(id,request_id,revision,status,mode,sender,recipient,subject,proposed_body,instruction,body,prepared_by,request_hash,coa_json,provider_thread_id,created,updated) VALUES('d1',?,1,'sent','staff','contact@trybiomod.com','buyer@example.invalid','s','','','b','staff','h','{}','desk-thread',1,1)").run(held.id);
 r=await send([mail({messageId:'m4',threadId:'desk-thread',body:'Thanks for the reply.'})]);assert.deepEqual(r,{ok:true,saved:0,joined:0});
 // Our own mail, stale mail and empty mail are not customer questions.
 r=await send([mail({messageId:'own',threadId:'t2',from:'contact@trybiomod.com'}),mail({messageId:'old',threadId:'t3',receivedAt:now-15*86400000}),mail({messageId:'empty',threadId:'t4',body:'  \n> quoted only'}),mail({messageId:'bad',threadId:'t5',from:'not an address'})]);
 assert.deepEqual(r,{ok:true,saved:0,joined:0});
 // A supplier pitch is filed as spam and alerts nobody.
 const before=sends.length;
 r=await send([mail({messageId:'pitch',threadId:'t6',from:'seller@example.invalid',subject:'99%+ Purity Peptides supplier, factory price',body:'We are a peptide manufacturer and supplier. Factory price list on WhatsApp +86 000 0000. https://seller.example.invalid'})]);
 assert.equal(r.saved,1);assert.equal(sql.prepare("SELECT status FROM requests WHERE json_extract(data,'$.email')='seller@example.invalid'").get().status,'spam');assert.equal(sends.length,before);
 // Malformed input and another mailbox are refused outright.
 await assert.rejects(()=>send([mail({messageId:'x',account:'someone@example.invalid'})]),e=>e.status===400);
 await assert.rejects(()=>send([mail({messageId:''})]),e=>e.status===400);
 await assert.rejects(()=>send(Array.from({length:21},(_,i)=>mail({messageId:'n'+i}))),e=>e.status===400);
 // The desk treats it as an ordinary customer message.
 const open=(await replies.handleReplyBridge(env,{action:'open_requests'})).requests;assert(open.some(o=>o.email==='buyer@example.invalid'));
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM change_events WHERE actor='Jarvis mailbox import'").get().n>0,true,'Imports are attributed in the change history');
 sql.close();
 console.log('PASS: mailbox email opens one attributed desk request with the customer\'s own words, alerts staff without the message, never emails the customer, is idempotent, joins a waiting conversation, leaves desk conversations to the follow-up import, files pitches as spam, and refuses malformed input. Synthetic records, intercepted provider.');
})().catch(e=>{console.error(e);process.exitCode=1;});
