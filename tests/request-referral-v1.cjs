// Refer a customer to the owner on real SQLite with a mocked mail provider. No network, real records or customers.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {DatabaseSync}=require('node:sqlite'),{randomUUID}=require('node:crypto');
const root=path.resolve(__dirname,'..');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,f);
global.fetch=async()=>{throw Error('Live I/O forbidden');};
const api=require('../lib/request-referral.ts');
(async()=>{
 const sql=new DatabaseSync(':memory:');for(const n of fs.readdirSync(path.join(root,'drizzle')).filter(n=>n.endsWith('.sql')).sort())sql.exec(fs.readFileSync(path.join(root,'drizzle',n),'utf8'));
 const db={prepare(q){const st=(v=[])=>({bind:(...n)=>st(n),first:async()=>sql.prepare(q).get(...v)||null,all:async()=>({results:sql.prepare(q).all(...v)}),run:async()=>({meta:sql.prepare(q).run(...v)})});return st();}};
 const env={DB:db,RESEND_API_KEY:'synthetic-key',STORE_ADMIN_EMAILS:'owner@example.invalid'};
 sql.prepare("INSERT INTO staff(email,name,role,active,created,updated,updated_by) VALUES('manager@example.invalid','Morgan','manager',1,0,0,'owner@example.invalid')").run();
 const make=(data,status='new')=>{const id=randomUUID();sql.prepare("INSERT INTO requests(id,owner,kind,data,status,created) VALUES(?,NULL,'contact',?,?,?)").run(id,JSON.stringify(data),status,Date.now());return id;};
 const row=id=>{const r=sql.prepare('SELECT data,status FROM requests WHERE id=?').get(id);return {status:r.status,data:JSON.parse(r.data)};};
 const manager={email:'manager@example.invalid',role:'manager'};const sent=[];
 const fake=async(url,init)=>{sent.push({url,headers:init.headers,body:JSON.parse(init.body)});return {ok:true,json:async()=>({id:randomUUID()})};};
 const id=make({name:'Synthetic Buyer',email:'buyer@example.invalid',subject:'Private label',message:'Can we partner?'});

 await assert.rejects(()=>api.referToOwner(env,{requestId:id},{email:'f@example.invalid',role:'fulfillment'},{fetch:fake}),e=>e.status===403,'Fulfillment cannot refer');
 await assert.rejects(()=>api.referToOwner(env,{requestId:randomUUID()},manager,{fetch:fake}),e=>e.status===404);
 assert.equal(sent.length,0);

 const out=await api.referToOwner(env,{requestId:id,note:'He can meet this week.'},manager,{fetch:fake});
 assert.equal(sent.length,1);const mail=sent[0].body;
 assert.deepEqual(mail.to,['buyer@example.invalid'],'The customer is the recipient');
 assert.deepEqual(mail.cc,['ash@biomodcompounds.com','manager@example.invalid'],'Owner and the sender are copied');
 assert.deepEqual(mail.reply_to,mail.cc,'Replies reach the owner and the sender');
 assert.match(mail.from,/contact@trybiomod\.com/);
 assert.match(mail.subject,/Introduction to Dr\. Ash Taha/);
 assert(mail.text.startsWith('Hi Synthetic,'));assert(mail.text.includes('Dr. Ash Taha, one of our founders'));assert(mail.text.includes('work out an arrangement with you'));
 assert(mail.text.includes('He can meet this week.'));assert(mail.text.includes('Best regards,\nMorgan\nBIOMOD'));
 assert(!/peptide/i.test(mail.text+mail.subject+mail.html),'No restricted wording');
 assert(!mail.text.includes('Can we partner?'),'The customer message is not quoted back');
 assert.equal(out.referral.status,'accepted');assert.equal(out.status,'resolved');
 const saved=row(id);assert.equal(saved.status,'resolved','A handed-over request is archived');assert.equal(saved.data.referral.status,'accepted');assert.equal(saved.data.message,'Can we partner?','Request content is kept');
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM change_events WHERE entity_id=? AND action='request.referral'").get(id).n,1,'Recorded in the change history');

 // One introduction per request.
 await assert.rejects(()=>api.referToOwner(env,{requestId:id},manager,{fetch:fake}),e=>e.status===409&&/already introduced/.test(e.message));assert.equal(sent.length,1);

 // The address setting overrides the default; an already archived request stays archived.
 sql.prepare("INSERT INTO settings(key,value) VALUES('owner_referral_v1',?)").run(JSON.stringify({email:'Founder@Example.invalid'}));
 const id2=make({name:'',email:'second@example.invalid',subject:'Hello',message:'<b>x</b>'},'resolved');
 const two=await api.referToOwner(env,{requestId:id2},{email:'owner@example.invalid',role:'owner'},{fetch:fake});
 assert.deepEqual(sent[1].body.cc,['founder@example.invalid','owner@example.invalid']);assert(sent[1].body.text.startsWith('Hello,'));assert.equal(two.status,'resolved');
 assert(sent[1].body.text.includes('Best regards,\nBIOMOD'));

 // A definite rejection sends nothing and allows another try.
 const id3=make({name:'Third',email:'third@example.invalid',subject:'s',message:'m'});
 await assert.rejects(()=>api.referToOwner(env,{requestId:id3},manager,{fetch:async()=>({ok:false,status:422,json:async()=>({})})}),e=>e.status===502&&/Nothing was sent/.test(e.message));
 assert.equal(row(id3).data.referral.status,'failed');assert.equal(row(id3).status,'new');
 await api.referToOwner(env,{requestId:id3},manager,{fetch:fake});assert.equal(row(id3).data.referral.status,'accepted');

 // A lost acknowledgement stays locked: no second email on retry.
 const id4=make({name:'Fourth',email:'fourth@example.invalid',subject:'s',message:'m'});const before=sent.length;
 await assert.rejects(()=>api.referToOwner(env,{requestId:id4},manager,{fetch:async()=>{throw Error('Synthetic response loss');}}),e=>e.status===502&&/unconfirmed/.test(e.message));
 await assert.rejects(()=>api.referToOwner(env,{requestId:id4},manager,{fetch:fake}),e=>e.status===409&&/unconfirmed/.test(e.message));
 assert.equal(sent.length,before);assert.equal(row(id4).data.referral.status,'sending');assert.equal(row(id4).status,'new');

 // Spam, deleted and address-less requests are refused before any provider call.
 for(const [data,status] of [[{name:'S',email:'s@example.invalid'},'spam'],[{name:'D',email:'d@example.invalid'},'deleted'],[{name:'N',email:'not-an-email'},'new']])
  await assert.rejects(()=>api.referToOwner(env,{requestId:make(data,status)},manager,{fetch:fake}),e=>[400,409].includes(e.status));
 assert.equal(sent.length,before);

 // Wiring: the action needs the send permission, and the desk shows the button.
 const read=f=>fs.readFileSync(path.join(root,f),'utf8');
 assert(read('lib/store-api/admin-write.ts').includes("'admin-request-refer': 'requests:send'"));
 assert(read('components/store/request-inbox.tsx').includes('Refer to {referralOwner.name}'));
 console.log('request-referral-v1: ok');
})().catch(e=>{console.error(e);process.exit(1);});
