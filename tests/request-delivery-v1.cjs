// The store sends a staff reply itself (owner request, Dec 4 2026): no computer has to be on.
// Real SQLite with every migration; synthetic records; the mail provider is a recorded stand-in. No network.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {DatabaseSync}=require('node:sqlite'),{randomUUID}=require('node:crypto');
const root=path.resolve(__dirname,'..');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,f);
let strays=0;global.fetch=async()=>{strays++;throw Error('External calls are forbidden in this fixture');};
const replies=require('../lib/request-replies.ts'),delivery=require('../lib/request-delivery.ts'),care=require('../lib/customer-mail.ts'),mailbox=require('../lib/request-mailbox.ts'),composer=require('../lib/reply-composer.ts'),originals=require('./fixtures/coa-originals-v1.cjs').reports;
const SENDER='contact@trybiomod.com',STAFF={email:'synthetic-staff@example.invalid',role:'support'},OWNER={email:'synthetic-owner@example.invalid',role:'owner'},COPY='owner-copy@example.invalid',CUSTOMER='reply-fixture@example.invalid';
const MINUTE=60000,HOUR=3600000;

function setup({store=true,name=null,key='fixture-mail-key'}={}){
 const sql=new DatabaseSync(':memory:');
 for(const file of fs.readdirSync(path.join(root,'drizzle')).filter(n=>n.endsWith('.sql')).sort())sql.exec(fs.readFileSync(path.join(root,'drizzle',file),'utf8'));
 const db={prepare(query){const statement=(values=[])=>({_sql:query,bind:(...next)=>statement(next),first:async()=>sql.prepare(query).get(...values)||null,all:async()=>({results:sql.prepare(query).all(...values)}),_execute(){const s=sql.prepare(query);if(s.columns().length){const results=s.all(...values);return {results,success:true,meta:{changes:sql.prepare('SELECT changes() n').get().n}};}return {results:[],success:true,meta:s.run(...values)};},async run(){return this._execute();}});return statement();},async batch(statements){sql.exec('BEGIN');try{const out=statements.map(s=>s._execute());sql.exec('COMMIT');return out;}catch(error){sql.exec('ROLLBACK');throw error;}}};
 const env={DB:db,...(key?{RESEND_API_KEY:key}:{})};
 const setting=(k,v)=>sql.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k,JSON.stringify(v));
 if(store)setting('reply_delivery_v1',{mode:'store'});
 if(name)setting('customer_care_v1',{name});
 setting('reply_staff_send_v1',{bcc:COPY});
 sql.prepare("INSERT INTO staff(email,name,role,active,created,updated,updated_by) VALUES(?,'Sam','support',1,0,0,'synthetic-owner@example.invalid')").run(STAFF.email);
 const request=(data={})=>{const id=randomUUID();sql.prepare("INSERT INTO requests(id,owner,kind,data,created) VALUES(?,NULL,'contact',?,?)").run(id,JSON.stringify({name:'Synthetic Buyer',email:CUSTOMER,subject:'Product question',message:'Is lot <QA-1> in stock?\nSecond line & more.',...data}),Date.now()-5*MINUTE);return id;};
 // A staff member writes the reply. send:true is the press on Send.
 const write=(requestId,body,{send=false,actor=STAFF,expectedRevision=null,coaSha256}={})=>replies.prepareRequestReply(env,{requestId,mode:'staff',body,expectedRevision,...(coaSha256!==undefined?{coaSha256}:{}),...(send?{send:true}:{})},actor);
 const sent=[];let answers=[];
 // Stand-in for the mail provider: records every call and answers from a queue (default: accepted).
 const provider=async(url,init)=>{const call={url,headers:init.headers,body:JSON.parse(init.body),raw:init.body};sent.push(call);const next=answers.length?answers.shift():{status:200,body:{id:randomUUID()}};if(next.throw)throw Error('synthetic network failure');return new Response(JSON.stringify(next.body??{}),{status:next.status,headers:{'content-type':'application/json'}});};
 const deps={fetch:provider};
 const row=id=>sql.prepare('SELECT * FROM request_reply_drafts WHERE id=?').get(id);
 const status=id=>sql.prepare('SELECT status FROM requests WHERE id=?').get(id).status;
 return {sql,env,setting,request,write,sent,deps,row,status,answer:(...list)=>{answers=list;},deliver:(id,options)=>delivery.deliverStaffReply(env,id,deps,options),cron:()=>delivery.runStaffReplyDelivery(env,deps),bridge:p=>replies.handleReplyBridge(env,p)};
}
const age=(f,id,column,ms)=>f.sql.prepare(`UPDATE request_reply_drafts SET ${column}=${column}-? WHERE id=?`).run(ms,id);

(async()=>{
 // 1. Switch off (as shipped): nothing here acts, and a computer's bridge still takes staff replies.
 {const f=setup({store:false}),requestId=f.request(),saved=await f.write(requestId,'Hello there.',{send:true});
  assert.equal(await replies.storeSendsReplies(f.env),false);
  assert.equal(await delivery.settleStaffReply(f.env,requestId,f.deps),null);
  age(f,saved.id,'updated',10*MINUTE);assert.deepEqual(await f.cron(),{handled:0,failed:0});
  assert.equal(f.row(saved.id).status,'queued','The store leaves the reply for the bridge while the switch is off');
  const {job}=await f.bridge({action:'claim'});assert.equal(job.id,saved.id,'The bridge still prepares staff replies');
  const options=await replies.replyDeskOptions(f.env);assert.equal(options.storeSends,false);assert.equal(options.careName,'Kim C.');
  assert.equal(f.sent.length,0);}
 // 2. Switch on: a computer's bridge no longer takes staff replies, and the store never takes an AI draft.
 {const f=setup(),requestId=f.request(),saved=await f.write(requestId,'Hello there.',{send:true});
  assert.equal(await replies.storeSendsReplies(f.env),true);
  assert.deepEqual(await f.bridge({action:'claim'}),{job:null},'The bridge skips staff replies while the store sends them');
  assert.equal(f.row(saved.id).status,'queued');
  const aiRequest=f.request({email:'other-fixture@example.invalid'}),ai=await replies.prepareRequestReply(f.env,{requestId:aiRequest,mode:'ai',expectedRevision:null},STAFF);
  assert.deepEqual(await f.deliver(ai.id),{state:'idle',message:''},'The store never prepares or sends an AI draft');
  assert.equal(f.row(ai.id).status,'queued');
  age(f,ai.id,'updated',10*MINUTE);age(f,saved.id,'updated',-10*MINUTE);
  const {job}=await f.bridge({action:'claim'});assert.equal(job.id,ai.id,'AI drafts still go to the bridge');
  assert.equal(f.sent.length,0);}

 // 3. Save draft: prepared by the store, never sent, never approved.
 {const f=setup(),requestId=f.request(),saved=await f.write(requestId,'A draft for later.');
  assert.deepEqual(await f.deliver(saved.id),{state:'draft',message:'Draft saved. Nothing was sent.'});
  const r=f.row(saved.id);assert.equal(r.status,'ready');assert.match(r.ready_id,/^store-[0-9a-f-]{36}$/);assert.equal(r.body,'A draft for later.');assert.equal(r.approved_at,null);assert.equal(r.model,'staff');
  assert.deepEqual(await delivery.settleStaffReply(f.env,requestId,f.deps),{state:'draft',message:'Draft saved. Nothing was sent.'},'A second pass changes nothing');
  age(f,saved.id,'updated',10*MINUTE);assert.deepEqual(await f.cron(),{handled:0,failed:0},'A saved draft is never picked up for sending');
  assert.equal(f.sent.length,0);assert.equal(f.status(requestId),'new');}

 // 4. Send: one email to the customer, from the store mailbox, the owner copied, recorded as sent.
 {const f=setup(),requestId=f.request(),saved=await f.write(requestId,'Hello <there>.\n\nSecond paragraph & more.',{send:true});
  assert.deepEqual(await f.deliver(saved.id),{state:'sent',message:'Sent to '+CUSTOMER+'.'});
  assert.equal(f.sent.length,1);const call=f.sent[0],mail=call.body;
  assert.equal(call.url,'https://api.resend.com/emails');assert.equal(call.headers.Authorization,'Bearer fixture-mail-key');
  assert.equal(call.headers['Idempotency-Key'],'desk-reply-'+saved.id+'-r'+saved.revision,'One key per reply revision: the provider sends it once');
  assert.equal(mail.from,'Kim C. | BioMod Customer Care <'+SENDER+'>','The default name stands until one is saved');
  assert.deepEqual(mail.to,[CUSTOMER]);assert.deepEqual(mail.bcc,[COPY],'A reply staff send is blind-copied to the owner');assert.equal(mail.reply_to,SENDER);assert.equal(mail.subject,'Re: Product question');
  assert(mail.html.startsWith('<p>Hello &#60;there&#62;.</p><p>Second paragraph &#38; more.</p><blockquote><p>Synthetic Buyer wrote:<br>Is lot &#60;QA-1&#62; in stock?<br>Second line &#38; more.</p></blockquote>'),'The typed reply and the customer question are escaped');
  assert(mail.html.includes('<div style="font-weight:700">Kim C.</div><div>BioMod Customer Care</div>'));assert(mail.html.includes('For research use only.'));assert(mail.html.includes('CONFIDENTIALITY NOTICE'));
  assert.equal(mail.text,undefined);assert.equal(mail.attachments,undefined);assert.deepEqual(Object.keys(mail).sort(),['bcc','from','html','reply_to','subject','to']);
  const r=f.row(saved.id);assert.equal(r.status,'sent');assert.match(r.provider_message_id,/^[0-9a-f-]{36}$/);assert.equal(r.send_locked_at,null);assert.equal(r.provider_thread_id,null);assert.equal(r.approved_by,STAFF.email);
  assert.equal(f.status(requestId),'resolved','An answered request leaves To reply');
  const message=f.sql.prepare("SELECT * FROM request_reply_messages WHERE request_id=? AND direction='outgoing'").get(requestId);
  assert.equal(message.ready_id,r.ready_id);assert.equal(message.recipient,CUSTOMER);assert.equal(message.sender,SENDER);assert.equal(message.provider_message_id,r.provider_message_id);assert(!message.body.includes('CONFIDENTIALITY'),'The saved copy is the reply itself');
  assert(f.sql.prepare("SELECT 1 x FROM change_events WHERE actor='Store reply sender' LIMIT 1").get(),'Store steps are recorded under their own name');
  assert(!f.sql.prepare("SELECT 1 x FROM change_events WHERE actor='Jarvis reply bridge' LIMIT 1").get());
  assert.deepEqual(await f.deliver(saved.id),{state:'sent',message:'Sent to '+CUSTOMER+'.'});age(f,saved.id,'updated',HOUR);assert.deepEqual(await f.cron(),{handled:0,failed:0});
  assert.equal(f.sent.length,1,'A sent reply is never sent again');
  // The customer answers. The email is new to every computer; it joins this conversation and reopens it.
  const sentAt=message.created,email=(o={})=>({account:SENDER,messageId:'in-1',threadId:'thread-new',from:'Reply-Fixture@Example.invalid',name:'Synthetic Buyer',subject:'RE: Re: Product question',body:'Thank you. One more question.\n\nOn Dec 4, 2026, Kim wrote:\n> Hello',receivedAt:sentAt+1,...o});
  const inbound=messages=>f.bridge({action:'mailbox_inquiries',messages}),requestCount=()=>f.sql.prepare('SELECT COUNT(*) n FROM requests').get().n;
  const before=requestCount();
  assert.deepEqual(await inbound([email()]),{ok:true,saved:0,joined:1});assert.equal(requestCount(),before,'No second request for an answer');
  assert.equal(f.status(requestId),'in_progress','The answered request is back in To reply');
  const incoming=f.sql.prepare("SELECT * FROM request_reply_messages WHERE request_id=? AND direction='incoming'").get(requestId);
  assert.equal(incoming.body,'Thank you. One more question.');assert.equal(incoming.provider_thread_id,'thread-new');assert.equal(incoming.sender,CUSTOMER);
  assert.deepEqual(await inbound([email()]),{ok:true,saved:0,joined:0},'The same email is stored once');
  assert.deepEqual(await inbound([email({messageId:'in-2',body:'And another thing.',receivedAt:sentAt+2,subject:'a changed subject'})]),{ok:true,saved:0,joined:1},'Later email in that conversation follows it');
  assert.deepEqual(await inbound([email({messageId:'in-3',threadId:'thread-other',subject:'Something else entirely',receivedAt:sentAt+3})]),{ok:true,saved:1,joined:0},'An unrelated subject is a request of its own');
  assert.deepEqual(await inbound([email({messageId:'in-4',threadId:'thread-third',from:'stranger@example.invalid',receivedAt:sentAt+3})]),{ok:true,saved:1,joined:0},'Another sender never joins this customer');
  assert.deepEqual(await inbound([email({messageId:'in-5',threadId:'thread-early',receivedAt:sentAt-1000})]),{ok:true,saved:1,joined:0},'Email from before the reply is not an answer to it');
  assert.equal(requestCount(),before+3);assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM request_reply_messages WHERE request_id=? AND direction='incoming'").get(requestId).n,2);
  // The next reply in the same conversation goes out as its own email, once.
  await new Promise(resolve=>setTimeout(resolve,25));
  const again=await f.write(requestId,'Here is the answer.',{send:true,expectedRevision:f.row(saved.id).revision});
  assert.equal((await f.deliver(again.id)).state,'sent');assert.equal(f.sent.length,2);assert.equal(f.sent[1].headers['Idempotency-Key'],'desk-reply-'+saved.id+'-r'+again.revision);assert.notEqual(again.revision,saved.revision);
  assert.equal(f.status(requestId),'resolved');}

 // 5. The saved name is on the From line and the sign-off. An owner's own send is not copied to the owner.
 {const f=setup({name:'Bryan'}),requestId=f.request(),saved=await f.write(requestId,'Hello.',{send:true,actor:OWNER});
  const options=await replies.replyDeskOptions(f.env);assert.equal(options.storeSends,true);assert.equal(options.careName,'Bryan');
  assert.equal((await f.deliver(saved.id)).state,'sent');const mail=f.sent[0].body;
  assert.equal(mail.from,'Bryan | BioMod Customer Care <'+SENDER+'>');assert(mail.html.includes('<div style="font-weight:700">Bryan</div><div>BioMod Customer Care</div>'));assert(!mail.html.includes('Kim'));
  assert.equal(mail.bcc,undefined);assert.equal(mail.reply_to,SENDER);}
 assert.equal(delivery.replyHtml('Hi',{name:'A',message:'M',origin:'order'}),'<p>Hi</p>','An email the store started carries no quoted question');
 assert.equal(delivery.replyHtml('Hi',{name:'',message:'M',origin:''}),'<p>Hi</p><blockquote><p>You wrote:<br>M</p></blockquote>');
 assert.equal(delivery.replyHtml('Hi',{name:'A',message:'  ',origin:''}),'<p>Hi</p>');

 // 5b. A matched lab report: exactly the verified original PDF is attached, and a report that changed is never sent.
 {const f=setup(),report=originals[0],extra=originals[1];for(const original of originals)f.sql.prepare('INSERT INTO coa_original_reports(sha256,data,enabled) VALUES(?,?,1)').run(original.sha256,JSON.stringify(original));
  const requestId=f.request({subject:`COA request: ${report.productName} / ${report.lot}`,labelLot:report.lot});
  const preview=await replies.previewReplyAttachments(f.env,{requestId,expectedRevision:null,coaSha256:report.sha256},STAFF);assert.equal(preview.coa.state,'matched');
  const saved=await f.write(requestId,composer.preparedCoaReply(preview.coa),{send:true,coaSha256:report.sha256});
  assert.equal((await f.deliver(saved.id)).state,'sent');const mail=f.sent[0].body;
  assert.deepEqual(mail.attachments,[{filename:report.filename,content:report.base64}],'The original bytes, nothing else');assert.equal(f.row(saved.id).status,'sent');
  // Two reports on one reply.
  const both=f.request({subject:'Report questions',email:'two-reports@example.invalid'}),pair=report.sha256+','+extra.sha256,second=await replies.previewReplyAttachments(f.env,{requestId:both,expectedRevision:null,coaSha256:pair},STAFF);
  const two=await f.write(both,composer.preparedCoaReply(second.coa),{send:true,coaSha256:pair});assert.equal((await f.deliver(two.id)).state,'sent');
  assert.deepEqual(f.sent[1].body.attachments,[{filename:report.filename,content:report.base64},{filename:extra.filename,content:extra.base64}]);
  // The report is replaced after the press on Send and before the email is built: no email.
  const third=f.request({subject:`COA request: ${report.productName} / ${report.lot}`,labelLot:report.lot,email:'changed-report@example.invalid'}),held=await f.write(third,composer.preparedCoaReply(preview.coa),{send:true,coaSha256:report.sha256});
  const {job}=await replies.claimStaffReply(f.env,held.id);await replies.handleReplyBridge(f.env,{action:'complete',id:job.id,revision:job.revision,leaseToken:job.leaseToken,readyId:'store-'+randomUUID(),body:job.proposedBody,model:'staff'},replies.STORE_SENDER);
  f.sql.prepare('UPDATE coa_original_reports SET data=? WHERE sha256=?').run(JSON.stringify({...report,base64:Buffer.from('%PDF-TAMPERED').toString('base64')}),report.sha256);
  const out=await f.deliver(held.id);assert.equal(out.state,'stopped');assert.equal(f.row(held.id).approved_at,null);assert.equal(f.row(held.id).status,'ready');assert.equal(f.sent.length,2,'A report that no longer verifies is never attached or sent');}

 // 6. The provider did not answer: the reply stays locked, and the five-minute run repeats the same email under the same key.
 for(const first of [{status:503},{throw:true},{status:429},{status:409,body:{name:'concurrent_idempotent_requests'}},{status:200,body:{id:'not-an-id'}}]){
  const f=setup(),requestId=f.request(),saved=await f.write(requestId,'Hello.',{send:true});f.answer(first);
  assert.deepEqual(await f.deliver(saved.id),{state:'sending',message:'Sending now. Nothing else to press.'});
  let r=f.row(saved.id);assert.equal(r.status,'sending');assert.equal(r.provider_message_id,null);assert(r.send_locked_at>0);assert.equal(f.status(requestId),'new','Not answered until the provider accepts it');
  assert.deepEqual(await f.deliver(saved.id),{state:'sending',message:'Sending now. Nothing else to press.'},'A second press cannot start a second email');
  assert.deepEqual(await f.cron(),{handled:0,failed:0},'A send in flight is given two minutes');assert.equal(f.sent.length,1);
  age(f,saved.id,'send_locked_at',3*MINUTE);assert.deepEqual(await f.cron(),{handled:1,failed:0});
  r=f.row(saved.id);assert.equal(r.status,'sent');assert.equal(f.status(requestId),'resolved');assert.equal(f.sent.length,2);
  assert.equal(f.sent[1].headers['Idempotency-Key'],f.sent[0].headers['Idempotency-Key']);assert.equal(f.sent[1].raw,f.sent[0].raw,'The repeat is the identical email');
  assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM request_reply_messages WHERE request_id=? AND direction='outgoing'").get(requestId).n,1);}

 // 7. The provider refused the first try: nothing went out, staff see why, and Send works again.
 {const f=setup(),requestId=f.request(),saved=await f.write(requestId,'Hello.',{send:true});f.answer({status:422,body:{name:'validation_error'}});
  assert.deepEqual(await f.deliver(saved.id),{state:'stopped',message:'The mail service refused this email, so it was not sent. Check the address and send it again.'});
  let r=f.row(saved.id);assert.equal(r.status,'needs_review');assert.equal(r.reason,delivery.STORE_SEND_REFUSED);assert.equal(r.approved_at,null);assert.equal(r.approved_by,null);assert.equal(r.send_locked_at,null);assert.equal(f.status(requestId),'new');
  age(f,saved.id,'updated',HOUR);assert.deepEqual(await f.cron(),{handled:0,failed:0});assert.equal(f.sent.length,1,'A refused email is never repeated on its own');
  const again=await f.write(requestId,'Hello.',{send:true,expectedRevision:r.revision});assert.equal((await f.deliver(again.id)).state,'sent');
  assert.equal(f.sent.length,2);assert.notEqual(f.sent[1].headers['Idempotency-Key'],f.sent[0].headers['Idempotency-Key'],'A new press is a new email');}

 // 8. A repeat that cannot prove the first try: released for a person to check, never sent blind.
 for(const second of [{status:409,body:{name:'invalid_idempotent_request'}},{status:422,body:{name:'validation_error'}},{status:403,body:{}}]){
  const f=setup(),requestId=f.request(),saved=await f.write(requestId,'Hello.',{send:true});f.answer({throw:true},second);
  assert.equal((await f.deliver(saved.id)).state,'sending');age(f,saved.id,'send_locked_at',3*MINUTE);assert.deepEqual(await f.cron(),{handled:1,failed:0});
  const r=f.row(saved.id);assert.equal(r.status,'needs_review');assert.equal(r.reason,delivery.STORE_SEND_UNKNOWN);assert.equal(r.approved_at,null);assert.equal(r.send_locked_at,null);assert.equal(f.status(requestId),'new');
  age(f,saved.id,'updated',HOUR);assert.deepEqual(await f.cron(),{handled:0,failed:0});assert.equal(f.sent.length,2);}
 // Past the provider's one-day memory of a key, a repeat could be a second email: released without a call.
 {const f=setup(),requestId=f.request(),saved=await f.write(requestId,'Hello.',{send:true});f.answer({throw:true});
  assert.equal((await f.deliver(saved.id)).state,'sending');age(f,saved.id,'send_locked_at',24*HOUR);assert.deepEqual(await f.cron(),{handled:1,failed:0});
  assert.equal(f.row(saved.id).reason,delivery.STORE_SEND_UNKNOWN);assert.equal(f.row(saved.id).status,'needs_review');assert.equal(f.sent.length,1);}
 // The email can no longer be rebuilt exactly as it was locked: released without a call.
 {const f=setup(),requestId=f.request(),saved=await f.write(requestId,'Hello.',{send:true});f.answer({status:503});
  assert.equal((await f.deliver(saved.id)).state,'sending');
  f.sql.prepare('UPDATE requests SET data=? WHERE id=?').run(JSON.stringify({name:'Synthetic Buyer',email:CUSTOMER,subject:'Product question',message:'A different question.'}),requestId);
  age(f,saved.id,'send_locked_at',3*MINUTE);assert.deepEqual(await f.cron(),{handled:1,failed:0});
  assert.equal(f.row(saved.id).reason,delivery.STORE_SEND_UNKNOWN);assert.equal(f.sent.length,1);}

 // 9. No mail service: a first try withdraws the approval; a locked send waits and is never released blind.
 {const f=setup({key:null}),requestId=f.request(),saved=await f.write(requestId,'Hello.',{send:true});
  assert.deepEqual(await f.deliver(saved.id),{state:'stopped',message:'The store mail service is not available, so nothing was sent. Tell the owner.'});
  const r=f.row(saved.id);assert.equal(r.status,'ready');assert.equal(r.approved_at,null);assert.equal(r.reason,delivery.STORE_MAIL_UNAVAILABLE);assert.equal(r.send_locked_at,null);assert.equal(f.sent.length,0);
  age(f,saved.id,'updated',HOUR);assert.deepEqual(await f.cron(),{handled:0,failed:0});}
 {const f=setup(),requestId=f.request(),saved=await f.write(requestId,'Hello.',{send:true});f.answer({status:503});
  assert.equal((await f.deliver(saved.id)).state,'sending');delete f.env.RESEND_API_KEY;age(f,saved.id,'send_locked_at',3*MINUTE);
  assert.deepEqual(await f.cron(),{handled:1,failed:0});assert.equal(f.row(saved.id).status,'sending');assert.equal(f.sent.length,1);}

 // 10. The desk's own safeguards decide. A refusal reaches staff in words and no email is attempted.
 {const f=setup(),requestId=f.request(),saved=await f.write(requestId,'Hello.',{send:true});
  f.sql.prepare("UPDATE requests SET status='deleted' WHERE id=?").run(requestId);
  const out=await f.deliver(saved.id);assert.equal(out.state,'stopped');assert.notEqual(f.row(saved.id).status,'sent');assert.equal(f.sent.length,0,'A deleted request is never answered');}
 {const f=setup(),requestId=f.request(),saved=await f.write(requestId,'Hello.',{send:true});
  // The pass that prepared the reply was interrupted before sending; then the customer's address was corrected.
  const {job}=await replies.claimStaffReply(f.env,saved.id);await replies.handleReplyBridge(f.env,{action:'complete',id:job.id,revision:job.revision,leaseToken:job.leaseToken,readyId:'store-'+randomUUID(),body:job.proposedBody,model:'staff'},replies.STORE_SENDER);
  assert.equal(f.row(saved.id).status,'ready');assert(f.row(saved.id).approved_at>0);
  f.sql.prepare('UPDATE requests SET data=? WHERE id=?').run(JSON.stringify({name:'Synthetic Buyer',email:'changed-fixture@example.invalid',subject:'Product question',message:'Is lot <QA-1> in stock?\nSecond line & more.'}),requestId);
  const out=await f.deliver(saved.id);assert.equal(out.state,'stopped');assert(out.message.length>20&&/[.]$/.test(out.message),'The reason is a sentence staff can read');
  const r=f.row(saved.id);assert.equal(r.status,'ready');assert.equal(r.approved_at,null,'The approval is withdrawn');assert.equal(r.reason,out.message);assert.equal(r.send_locked_at,null);assert.equal(f.sent.length,0);
  age(f,saved.id,'updated',HOUR);assert.deepEqual(await f.cron(),{handled:0,failed:0});assert.equal(f.sent.length,0);}

 // 11. A reply a computer prepared or locked stays that computer's: the store never sends, repeats or releases it.
 {const f=setup({store:false}),requestId=f.request(),saved=await f.write(requestId,'Hello.',{send:true});
  const {job}=await f.bridge({action:'claim'}),readyId=randomUUID();await f.bridge({action:'complete',id:job.id,revision:job.revision,leaseToken:job.leaseToken,readyId,body:job.proposedBody,model:'staff'});
  f.setting('reply_delivery_v1',{mode:'store'});
  assert.equal((await f.deliver(saved.id)).state,'idle');age(f,saved.id,'updated',HOUR);assert.deepEqual(await f.cron(),{handled:0,failed:0});
  assert.equal(f.row(saved.id).status,'ready');assert.equal(f.row(saved.id).ready_id,readyId);assert(f.row(saved.id).approved_at>0);
  const body='<p>Hello.</p>';await f.bridge({action:'validate',id:job.id,revision:job.revision,readyId,recipient:CUSTOMER,sender:SENDER,attachmentSha256:null,body});
  age(f,saved.id,'send_locked_at',24*HOUR);assert.equal((await f.deliver(saved.id,{resume:true})).state,'sending');assert.deepEqual(await f.cron(),{handled:0,failed:0});
  assert.equal(f.row(saved.id).status,'sending','A computer lock is never released by the store');
  assert.equal(f.sent.length,0);}

 // 12. The five-minute run is the safety net when the screen's own pass never finished.
 {const f=setup(),requestId=f.request(),saved=await f.write(requestId,'Hello.',{send:true});
  assert.deepEqual(await f.cron(),{handled:0,failed:0},'A reply saved this minute is left to the pass that saved it');
  age(f,saved.id,'updated',2*MINUTE);assert.deepEqual(await f.cron(),{handled:1,failed:0});assert.equal(f.row(saved.id).status,'sent');assert.equal(f.sent.length,1);}
 {const f=setup(),requestId=f.request(),saved=await f.write(requestId,'Hello.',{send:true});
  await replies.claimStaffReply(f.env,saved.id);assert.equal(f.row(saved.id).status,'preparing');
  assert.deepEqual(await f.cron(),{handled:0,failed:0},'A reply being prepared is not taken twice');
  age(f,saved.id,'lease_until',10*MINUTE);assert.deepEqual(await f.cron(),{handled:1,failed:0});assert.equal(f.row(saved.id).status,'sent');assert.equal(f.sent.length,1);}
 {const f=setup(),requestId=f.request(),saved=await f.write(requestId,'Hello.',{send:true});age(f,saved.id,'updated',2*MINUTE);
  // Six replies waiting: one run takes five, the next takes the rest. A failing reply never blocks the others.
  const more=[];for(let i=0;i<5;i++){const id=f.request({email:`batch-${i}@example.invalid`}),reply=await f.write(id,'Hello.',{send:true});age(f,reply.id,'updated',2*MINUTE);more.push(reply.id);}
  assert.deepEqual(await f.cron(),{handled:5,failed:0});assert.deepEqual(await f.cron(),{handled:1,failed:0});assert.equal(f.sent.length,6);
  // The run never throws. An unreadable switch means "not on"; a failure after that is counted.
  assert.deepEqual(await delivery.runStaffReplyDelivery({DB:{prepare(){throw Error('synthetic database failure');}}},f.deps),{handled:0,failed:0});
  const flaky={DB:{...f.env.DB,prepare(query){if(query.includes('FROM request_reply_drafts WHERE mode='))throw Error('synthetic database failure');return f.env.DB.prepare(query);}}};
  assert.deepEqual(await delivery.runStaffReplyDelivery(flaky,f.deps),{handled:0,failed:1});}

 // 13. Names customers may see. Anything that could break a mail header or markup keeps the default.
 for(const good of ['Bryan','Kim C.',"Bryan O'Neil",'Ana-María','  Bryan   R.  '])assert.equal(care.careNameOf(good),good.replace(/\s+/g,' ').trim());
 for(const bad of ['','B','<b>Bryan</b>','Bryan <x@example.invalid>','Bryan, Care','Bryan\nBcc: x@example.invalid','Bryan"','4 Bryan','x'.repeat(41),null,undefined,7,{}])assert.equal(care.careNameOf(bad),null,String(bad));
 assert.equal(care.customerCareFor(undefined).displayName,'Kim C. | BioMod Customer Care');assert.equal(care.customerCareFor('Bryan').signatureText,'Bryan\nBioMod Customer Care');
 {const f=setup();f.setting('customer_care_v1',{name:'<script>'});assert.equal((await care.customerCare(f.env)).name,'Kim C.');
  f.sql.prepare("UPDATE settings SET value='not json' WHERE key='customer_care_v1'").run();assert.equal((await care.customerCare(f.env)).name,'Kim C.');
  f.sql.prepare("UPDATE settings SET value='not json' WHERE key='reply_delivery_v1'").run();assert.equal(await replies.storeSendsReplies(f.env),false,'An unreadable switch keeps the bridge');}

 // 14. Subjects compared without their reply marks.
 for(const [value,key] of [['Re: Product question','product question'],['RE: re:  Fwd: Product   question','product question'],['AW: Antw: Product question','product question'],['Re[2]: Product question','product question'],['Product question','product question'],['Re:','']])assert.equal(mailbox.subjectKey(value),key,value);
 assert.equal(mailbox.subjectKey('Re: '+'x'.repeat(300)).length,120);

 assert.equal(strays,0,'Nothing reached the network');
 console.log('PASS: the store prepares and sends a staff reply itself only while switched on; one email per press under one provider key, owner copied, saved name on the From line and sign-off; unanswered provider calls repeat the identical email, refusals and unprovable sends return to staff unsent-or-flagged, desk safeguards still decide, computer-owned replies untouched, and a customer answer rejoins its conversation. Real isolated SQLite, recorded provider, no network.');
})().catch(error=>{console.error(error);process.exit(1);});
