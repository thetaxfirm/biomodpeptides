/* The store's own mailbox reader over an in-memory database with every migration applied.
 * The mailbox provider and the mail provider are local stand-ins: no network, no real mailbox, no real customer.
 * Synthetic addresses only. The clock runs in the recent past, because the desk's own doors check the real time. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {createHash}=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const root=path.resolve(__dirname,'..');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,f);
(async()=>{
 // The mail provider (staff alerts only). Anything else that reaches the network fails the test.
 const sends=[];let strays=0;
 global.fetch=async(url,init)=>{if(url!=='https://api.resend.com/emails'){strays++;throw new Error('External calls are forbidden in this fixture');}sends.push(JSON.parse(init.body));return Response.json({id:'11111111-1111-4111-8111-111111111111'});};
 const sql=new DatabaseSync(':memory:');for(const n of fs.readdirSync(path.join(root,'drizzle')).filter(n=>n.endsWith('.sql')).sort())sql.exec(fs.readFileSync(path.join(root,'drizzle',n),'utf8'));
 const db={prepare(q){const st=(v=[])=>({_sql:q,bind:(...n)=>st(n),first:async()=>sql.prepare(q).get(...v)||null,all:async()=>({results:sql.prepare(q).all(...v)}),_execute(){const s=sql.prepare(q);if(s.columns().length){const results=s.all(...v);return {results,success:true,meta:{changes:sql.prepare('SELECT changes() n').get().n}};}return {results:[],success:true,meta:s.run(...v)};},async run(){return this._execute();}});return st();},async batch(list){sql.exec('BEGIN');try{const out=list.map(s=>s._execute());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const reader=require(path.join(root,'lib/mailbox-reader.ts')),inbox=require(path.join(root,'lib/request-mailbox.ts')),external=require(path.join(root,'lib/request-external.ts'));
 const env={DB:db,RESEND_API_KEY:'isolated-fixture',ORDER_EMAIL_FROM:'Fixture <sender@example.invalid>',MAILBOX_GOOGLE_CLIENT_ID:'fixture-client',MAILBOX_GOOGLE_CLIENT_SECRET:'fixture-secret',MAILBOX_GOOGLE_REFRESH_TOKEN:'fixture-refresh'};
 const setting=(key,value)=>sql.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,typeof value==='string'?value:JSON.stringify(value));
 setting('coa_delivery_v1',{enabled:true,replyTo:'contact@trybiomod.com',notifyTo:'support@example.invalid'});
 const MINUTE=60000,T0=Date.now()-10*3600000;let clock=T0;
 const sha=value=>createHash('sha256').update(value).digest('hex'),uuidFrom=h=>`${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20,32)}`;

 // The mailbox provider. It answers a token exchange and GET requests, and refuses to be asked anything else.
 const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
 const box=new Map(),calls=[],failing=new Map();let lastCalls=[],tokenMode='ok',listMode='ok',pageSize=0;
 async function google(url,init={}){
  const u=new URL(String(url)),method=init.method||'GET';
  if(u.href==='https://oauth2.googleapis.com/token'){
   calls.push({kind:'token',method,url:u.href});
   assert.equal(method,'POST');assert.equal(init.redirect,'manual');
   assert.deepEqual(Object.fromEntries(new URLSearchParams(init.body)),{client_id:'fixture-client',client_secret:'fixture-secret',refresh_token:'fixture-refresh',grant_type:'refresh_token'});
   if(tokenMode==='throw')throw new Error('offline');
   if(tokenMode==='revoked')return json({error:'invalid_grant',error_description:'Token has been expired or revoked.'},400);
   if(tokenMode==='wrong')return json({error:'invalid_client'},401);
   if(tokenMode==='down')return json({error:'backend'},503);
   return json({access_token:'fixture-access',expires_in:3599,token_type:'Bearer'});
  }
  assert.equal(u.origin,'https://gmail.googleapis.com');
  const kind=u.pathname==='/gmail/v1/users/me/messages'?'list':'message';
  calls.push({kind,method,url:u.href});
  assert.equal(method,'GET','The mailbox is only ever read');assert.equal(init.body,undefined);assert.equal(init.headers.Authorization,'Bearer fixture-access');assert.equal(init.redirect,'manual');
  if(kind==='list'){
   assert.equal(u.searchParams.get('includeSpamTrash'),'true','Spam and Trash are read too');assert.equal(u.searchParams.get('maxResults'),'500');
   const q=/^after:(\d+)$/.exec(u.searchParams.get('q'));assert(q,'The list asks for mail after a moment in time, and nothing fancier');
   if(listMode==='down')return json({error:{code:503,status:'UNAVAILABLE'}},503);
   if(listMode==='refused')return json({error:{code:401,status:'UNAUTHENTICATED'}},401);
   const all=[...box.values()].filter(m=>Number(m.internalDate)>=Number(q[1])*1000).sort((a,b)=>Number(b.internalDate)-Number(a.internalDate));
   const size=pageSize||500,start=Number(u.searchParams.get('pageToken')||0),page=all.slice(start,start+size);
   return json({...(page.length?{messages:page.map(m=>({id:m.id,threadId:m.threadId}))}:{}),...(start+size<all.length?{nextPageToken:String(start+size)}:{}),resultSizeEstimate:all.length});
  }
  assert.match(u.pathname,/^\/gmail\/v1\/users\/me\/messages\/[A-Za-z0-9_-]+$/);assert.equal(u.searchParams.get('format'),'full');
  const id=u.pathname.split('/').pop(),fault=failing.get(id);
  if(fault)return typeof fault==='function'?fault():json(fault.body||{error:{code:fault.status}},fault.status);
  return box.has(id)?json(box.get(id)):json({error:{code:404,status:'NOT_FOUND'}},404);
 }
 // One email as the mailbox provider returns it. Each is a little newer than the one before.
 const b64=value=>Buffer.from(value,'utf8').toString('base64url');let serial=0;
 function gmail(o={}){
  const id=(0x19a0000000000000n+BigInt(++serial)).toString(16),at=o.at??clock-4*MINUTE+serial*1000;
  const top=[{name:'From',value:o.from??'Buyer One <buyer@example.invalid>'},{name:'To',value:o.to??'BIOMOD <contact@trybiomod.com>'},{name:'Subject',value:o.subject??'Question'},...(o.headers||[])];
  const payload=o.payload?{...o.payload,headers:[...top,...(o.payload.headers||[])]}:{mimeType:'text/plain',filename:'',headers:[...top,{name:'Content-Type',value:'text/plain; charset="UTF-8"'}],body:{size:Buffer.byteLength(o.body??''),data:b64(o.body??'')}};
  const message={id,threadId:o.threadId||'thread-'+id,labelIds:o.labels||['INBOX','UNREAD'],snippet:o.snippet??'',internalDate:String(at),payload};
  box.set(id,message);return message;
 }
 const alerts=[];let alertSends=1;
 const run=async(o={})=>{const from=calls.length;const out=await reader.runMailboxReader(o.env||env,{fetch:google,now:()=>clock,alert:async text=>{alerts.push(text);return alertSends;},...o.deps});lastCalls=calls.slice(from);return out;};
 const next=async o=>{clock+=5*MINUTE;return run(o);};
 const kinds=()=>lastCalls.map(c=>c.kind),reads=()=>lastCalls.filter(c=>c.kind==='message').length;
 const state=()=>sql.prepare('SELECT * FROM mailbox_reader_state WHERE id=1').get();
 const outcome=m=>sql.prepare('SELECT outcome,attempts FROM mailbox_reader_seen WHERE message_id=?').get(m.id);
 const requests=()=>sql.prepare('SELECT id,status,data,created FROM requests ORDER BY rowid').all().map(r=>({...r,data:JSON.parse(r.data)}));
 const from=email=>requests().filter(r=>r.data.email===email);
 const only=email=>{const rows=from(email);assert.equal(rows.length,1,'One request from '+email);return rows[0];};
 const status=()=>reader.mailboxReaderStatus(env);

 // Off: one settings read and nothing else. An unreadable switch is off.
 assert.deepEqual(await reader.storeReadsMailbox(env),{on:false,since:null});
 let r=await run();assert.deepEqual(r,{ran:false,error:null,listed:0,read:0,saved:0,joined:0,answered:0,skipped:0,waiting:0,stuck:0});
 assert.equal(calls.length,0);assert.equal(state(),undefined);assert.deepEqual(await status(),{reads:false,checked:null,stuck:0});
 setting('mailbox_read_v1','not json');assert.equal((await reader.storeReadsMailbox(env)).on,false);
 setting('mailbox_read_v1',{mode:'bridge',since:T0});r=await run();assert.equal(r.ran,false);assert.equal(calls.length,0);assert.equal(state(),undefined);

 // On without a key: nothing is asked of the mailbox provider, the desk can see it, and the owner hears once.
 setting('mailbox_read_v1',{mode:'store',since:T0});
 assert.deepEqual(await reader.storeReadsMailbox(env),{on:true,since:T0});assert.deepEqual(await status(),{reads:true,checked:T0,stuck:0});
 const keyless={...env};delete keyless.MAILBOX_GOOGLE_REFRESH_TOKEN;
 clock=T0+MINUTE;r=await run({env:keyless});
 assert.deepEqual(r,{ran:true,error:'no_key',listed:0,read:0,saved:0,joined:0,answered:0,skipped:0,waiting:0,stuck:0});assert.equal(calls.length,0);
 let s=state();assert.equal(s.started,T0);assert.equal(s.since,T0);assert.equal(s.checked,null);assert.equal(s.attempted,clock);assert.equal(s.error,'no_key');assert.equal(s.alerted,null);
 assert.equal(alerts.length,0,'A short gap alerts nobody');assert.deepEqual(await status(),{reads:true,checked:T0,stuck:0});
 clock=T0+31*MINUTE;r=await run({env:keyless});assert.equal(alerts.length,1);assert(alerts[0].includes('The mailbox key is not set.'));
 assert(!alerts[0].includes('@')&&!/fixture-/.test(alerts[0]),'The alert carries no address and no key');assert.equal(state().alerted,clock);
 r=await next({env:keyless});assert.equal(alerts.length,1,'One alert per outage');

 // A customer email becomes one attributed desk request with the customer's own words. Staff are alerted once.
 const early=gmail({from:'Early Bird <early@example.invalid>',subject:'Sent before the switch',body:'This was already in the mailbox.',at:T0-5*MINUTE});
 const first=gmail({from:'Buyer One <buyer@example.invalid>',subject:'Question about my order',threadId:'thread-buyer-1',body:'Where is my parcel?\r\n\r\nOn Mon, Nov 30, 2026 at 9:00 AM Store <contact@trybiomod.com>\r\nwrote:\r\n> Thanks for your order.\r\n',at:T0+5*MINUTE});
 r=await next();assert.deepEqual(r,{ran:true,error:null,listed:2,read:2,saved:1,joined:0,answered:0,skipped:1,waiting:0,stuck:0});
 assert.deepEqual(kinds(),['token','list','message','message']);
 let all=requests();assert.equal(all.length,1);assert.equal(all[0].status,'new');
 assert.equal(all[0].id,uuidFrom(sha('mailbox-inquiry:contact@trybiomod.com:'+first.id)),'The same identifier a computer\'s bridge would give this email');
 assert.deepEqual(all[0].data,{name:'Buyer One',email:'buyer@example.invalid',subject:'Question about my order',message:'Where is my parcel?',origin:'mailbox',receivedAt:T0+5*MINUTE,mailbox:{account:'contact@trybiomod.com',threadId:'thread-buyer-1',messageIds:[first.id]}});
 assert.equal(sends.length,1);assert.deepEqual(sends[0].to,['support@example.invalid']);assert(!JSON.stringify(sends[0]).includes('parcel'),'The staff alert never copies the customer message');
 assert(sql.prepare("SELECT COUNT(*) n FROM change_events WHERE actor='Store mailbox reader'").get().n>0,'The reader\'s writes are attributed in the change history');
 s=state();assert.equal(s.checked,clock);assert.equal(s.since,clock);assert.equal(s.error,null);assert.equal(s.alerted,null,'A good run ends the outage');
 assert.deepEqual(JSON.parse(s.summary),{listed:2,read:2,saved:1,joined:0,answered:0,skipped:1,waiting:0,stuck:0});
 assert.deepEqual({...outcome(first)},{outcome:'saved',attempts:1});assert.deepEqual({...outcome(early)},{outcome:'before_start',attempts:1});
 assert.equal(from('early@example.invalid').length,0,'Mail from before the switch is left alone');assert.deepEqual(await status(),{reads:true,checked:clock,stuck:0});
 // The next run reads nothing twice.
 r=await next();assert.deepEqual(kinds(),['token','list']);assert.equal(r.read,0);assert.equal(requests().length,1);assert.equal(sends.length,1);
 // A computer's bridge meeting the same email afterwards changes nothing either.
 assert.deepEqual(await inbox.recordMailboxInquiries(env,[{account:'contact@trybiomod.com',messageId:first.id,threadId:'thread-buyer-1',from:'buyer@example.invalid',name:'Buyer One',subject:'Question about my order',body:'Where is my parcel?',receivedAt:T0+5*MINUTE}]),{ok:true,saved:0,joined:0});
 // A second email in the same conversation joins the request that is still waiting.
 const second=gmail({from:'Buyer One <buyer@example.invalid>',subject:'Re: Question about my order',threadId:'thread-buyer-1',body:'Any update?'});
 r=await next();assert.equal(r.joined,1);assert.equal(r.saved,0);assert.equal(outcome(second).outcome,'joined');
 all=requests();assert.equal(all.length,1);assert.match(all[0].data.message,/^Where is my parcel\?\n\nLater email, \d{4}-\d\d-\d\d \d\d:\d\d UTC:\nAny update\?$/);assert.deepEqual(all[0].data.mailbox.messageIds,[first.id,second.id]);assert.equal(sends.length,1);

 // Mail that is not a customer writing in is read and left out of the desk.
 const notCustomers={
  draft:gmail({labels:['DRAFT'],from:'BIOMOD <contact@trybiomod.com>',to:'someone@example.invalid',body:'Unfinished'}),
  own:gmail({from:'BIOMOD <contact@trybiomod.com>',subject:'Your order is confirmed',body:'Thanks'}),
  own2:gmail({from:'Orders <orders@trybiomod.com>',subject:'Receipt',body:'A receipt from the store itself'}),
  automated:gmail({from:'Away Person <away@example.invalid>',subject:'Automatic reply: Your order',body:'I am out of the office.',headers:[{name:'Auto-Submitted',value:'auto-replied'}]}),
  automated2:gmail({from:'Mail Delivery Subsystem <mailer-daemon@example.invalid>',subject:'Delivery Status Notification (Failure)',body:'Address not found'}),
  automated3:gmail({from:'Reports <reports@example.invalid>',subject:'Undeliverable',payload:{mimeType:'multipart/report',filename:'',parts:[{mimeType:'text/plain',filename:'',body:{data:b64('Could not deliver')}}]}}),
  bulk:gmail({from:'Deals <news@example.invalid>',subject:'Big sale',body:'Buy now',headers:[{name:'List-Unsubscribe',value:'<https://example.invalid/u>'}]}),
  bulk2:gmail({from:'Carrier <no-reply@example.invalid>',subject:'Your label',body:'Label created'}),
  no_sender:gmail({from:'undisclosed sender',subject:'Hello',body:'Who am I'}),
  // A customer's address typed into the display name is not the sender.
  no_sender2:gmail({from:'"buyer@example.invalid" <not-an-address>',subject:'Spoof',body:'Pretending'}),
  sent:gmail({labels:['SENT'],from:'BIOMOD <contact@trybiomod.com>',to:'Stranger <stranger@example.invalid>',subject:'Hello there',body:'A note to somebody the desk does not know.'}),
 };
 r=await next();assert.equal(r.read,11);assert.equal(r.saved,0);assert.equal(r.joined,0);assert.equal(r.answered,0);assert.equal(r.skipped,10);assert.equal(r.waiting,0);
 for(const [name,message] of Object.entries(notCustomers))assert.equal(outcome(message).outcome,name.replace(/\d$/,''),name);
 assert.equal(requests().length,1);assert.equal(sends.length,1);

 // List mail from somebody who is already a customer is still a customer writing in.
 const helpdesk=gmail({from:'Buyer One <buyer@example.invalid>',subject:'Sent through a helpdesk tool',threadId:'thread-buyer-2',body:'A second question in another conversation.',headers:[{name:'List-Unsubscribe',value:'<mailto:leave@example.invalid>'}]});
 sql.prepare("INSERT INTO orders(id,owner,request_key,status,data,total,created,updated) VALUES('cccccccc-cccc-4ccc-8ccc-cccccccccccc','guest:fixture','fixture-key','paid',?,1000,?,?)").run(JSON.stringify({email:'Orderer@Example.invalid'}),T0,T0);
 const orderer=gmail({from:'Orderer <orderer@example.invalid>',subject:'About my order',body:'Sent through a list service.',headers:[{name:'List-Id',value:'<list.example.invalid>'}]});
 r=await next();assert.equal(r.saved,2);assert.equal(outcome(helpdesk).outcome,'saved');assert.equal(only('orderer@example.invalid').status,'new');assert.equal(requests().length,3);assert.equal(sends.length,3);

 // What the desk shows for emails of other shapes: web-page mail, another alphabet table, files only, a reply typed
 // under the quote, and a forwarded email.
 const html=gmail({from:'Html Person <html@example.invalid>',subject:'Broken vial',payload:{mimeType:'multipart/alternative',filename:'',parts:[
  {mimeType:'text/plain',filename:'',headers:[{name:'Content-Type',value:'text/plain; charset=UTF-8'}],body:{size:2,data:b64(' \n')}},
  {mimeType:'text/html',filename:'',headers:[{name:'Content-Type',value:'text/html; charset="UTF-8"'}],body:{data:b64('<html><head><style>p{color:red}</style><title>Hi</title></head><body><p>Hello &amp; welcome,</p><p>My vial arrived <b>broken</b>.<br>Please advise.</p><blockquote>Old quoted text</blockquote></body></html>')}}]}});
 const latin=gmail({from:'Ren\u00e9e <renee@example.invalid>',subject:'Paiement',payload:{mimeType:'text/plain',filename:'',headers:[{name:'Content-Type',value:'text/plain; charset=ISO-8859-1'}],body:{data:Buffer.from('Caf\u00e9 d\u00e9j\u00e0 pay\u00e9','latin1').toString('base64url')}}});
 const filesOnly=gmail({from:'Photo Sender <photos@example.invalid>',subject:'Damaged box',payload:{mimeType:'multipart/mixed',filename:'',parts:[
  {mimeType:'text/plain',filename:'',body:{size:0}},{mimeType:'image/png',filename:'logo.png',body:{attachmentId:'a1',size:2000}},
  {mimeType:'application/pdf',filename:'label [final].pdf',body:{attachmentId:'a2',size:50000}},{mimeType:'image/jpeg',filename:'box.jpg',body:{attachmentId:'a3',size:900000}}]}});
 const bottom=gmail({from:'Bottom Poster <bottom@example.invalid>',subject:'Re: Did it arrive?',body:'> Did it arrive?\n> Thanks\n\nYes, it came today.'});
 const forward=gmail({from:'Forwarder <forwarder@example.invalid>',subject:'Fwd: Tracking',body:'---------- Forwarded message ---------\nFrom: Carrier <carrier@example.invalid>\nSubject: Tracking\n\nYour parcel is delayed.'});
 r=await next();assert.equal(r.saved,5);assert.equal(r.error,null);
 assert.equal(only('html@example.invalid').data.message,'Hello & welcome,\n\nMy vial arrived broken.\nPlease advise.');
 assert.equal(only('renee@example.invalid').data.message,'Caf\u00e9 d\u00e9j\u00e0 pay\u00e9');assert.equal(only('renee@example.invalid').data.name,'Ren\u00e9e');
 assert.equal(only('photos@example.invalid').data.message,'(This email has no text.)\n\n[Files attached: label final .pdf, box.jpg. Open the email in the store mailbox to see them.]');
 assert.equal(only('bottom@example.invalid').data.message,'Yes, it came today.');
 assert.equal(only('forwarder@example.invalid').data.message,'---------- Forwarded message ---------\nFrom: Carrier <carrier@example.invalid>\nSubject: Tracking\n\nYour parcel is delayed.');
 for(const m of [html,latin,filesOnly,bottom,forward])assert.equal(outcome(m).outcome,'saved');
 assert.equal(sends.length,8);

 // The mailbox provider's spam folder: a stranger's email is filed under Spam and alerts nobody. A customer's
 // email is never hidden there, and one that belongs to a waiting conversation joins it.
 const junk=gmail({labels:['SPAM'],from:'Stranger <junk@example.invalid>',subject:'Hello friend',body:'I have a question about shipping to Canada.'});
 const rescued=gmail({labels:['SPAM'],from:'Buyer One <buyer@example.invalid>',subject:'My payment',threadId:'thread-buyer-3',body:'My card was charged twice.'});
 const rescuedJoin=gmail({labels:['SPAM','TRASH'],from:'Buyer One <buyer@example.invalid>',subject:'Re: Question about my order',threadId:'thread-buyer-1',body:'Still waiting.'});
 r=await next();assert.equal(r.saved,2);assert.equal(r.joined,1);
 assert.equal(only('junk@example.invalid').status,'spam');assert.equal(from('buyer@example.invalid').find(q=>q.data.subject==='My payment').status,'new');
 assert.deepEqual(requests()[0].data.mailbox.messageIds,[first.id,second.id,rescuedJoin.id]);assert.match(requests()[0].data.message,/Still waiting\.$/);
 assert.equal(sends.length,9,'Only the customer\'s new request alerts staff');

 // A reply somebody sent straight from the mailbox marks the matching request answered, exactly as the bridge does.
 const asked='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 sql.prepare("INSERT INTO requests(id,owner,kind,data,status,created) VALUES(?,NULL,'contact',?,'new',?)").run(asked,JSON.stringify({name:'Asker',email:'asker@example.invalid',subject:'Storage question',message:'How do I store it?'}),clock-30*MINUTE);
 const answer=gmail({labels:['SENT'],from:'BIOMOD <contact@trybiomod.com>',to:'"Asker, The" <asker@example.invalid>',subject:'RE: Storage question',threadId:'thread-asker',body:'Keep it cold.\n\nOn Tue, Dec 1, 2026 at 8:00 AM Asker <asker@example.invalid> wrote:\n> How do I store it?'});
 const unrelated=gmail({labels:['SENT'],from:'BIOMOD <contact@trybiomod.com>',to:'asker@example.invalid',subject:'Something else',body:'An unrelated note.'});
 const autoSent=gmail({labels:['SENT'],from:'BIOMOD <contact@trybiomod.com>',to:'asker@example.invalid',subject:'Re: Storage question',body:'We are away.',headers:[{name:'Auto-Submitted',value:'auto-replied'}],at:clock-10*MINUTE});
 r=await next();assert.equal(r.answered,1);assert.equal(r.saved,0);
 assert.equal(outcome(answer).outcome,'sent');assert.equal(outcome(unrelated).outcome,'sent');assert.equal(outcome(autoSent).outcome,'automated','An automatic answer answers nobody');
 let external_=sql.prepare('SELECT id,request_id,source,account,message_id,sent_at,body,preview,recorded_by FROM request_external_replies').all();
 assert.equal(external_.length,1);
 assert.deepEqual({...external_[0]},{id:sha('mailbox:contact@trybiomod.com:'+answer.id+':'+asked),request_id:asked,source:'mailbox',account:'contact@trybiomod.com',message_id:answer.id,sent_at:Number(answer.internalDate),body:'Keep it cold.',preview:0,recorded_by:'Jarvis exact conversation check'});
 assert.equal(sql.prepare('SELECT status FROM requests WHERE id=?').get(asked).status,'resolved');
 assert.deepEqual(await external.recordMailboxReplies(env,[{requestId:asked,messageId:answer.id,account:'contact@trybiomod.com',recipient:'asker@example.invalid',sentAt:Number(answer.internalDate),subject:'RE: Storage question',body:'Keep it cold.',providerThreadId:'thread-asker',preview:false}]),{ok:true,saved:0},'The bridge finding the same reply saves nothing new');

 // An outage. The desk keeps showing the last full read, nothing is skipped, and the owner hears once after half an hour.
 const good=state().checked,sinceBefore=state().since,alertsBefore=alerts.length;assert.equal(good,clock);
 const fails=async(minutes,expected,expectedKinds)=>{clock=good+minutes*MINUTE;const out=await run();assert.equal(out.error,expected);assert.deepEqual(kinds(),expectedKinds);assert.equal(out.read,0);assert.equal(state().checked,good);assert.equal(state().since,sinceBefore);assert.equal(state().error,expected);return out;};
 const waitingEmail=gmail({from:'Patient Person <patient@example.invalid>',subject:'During the outage',body:'Sent while the mailbox could not be read.'});
 tokenMode='revoked';await fails(10,'key_refused',['token']);
 tokenMode='wrong';await fails(15,'key_rejected',['token']);
 tokenMode='down';await fails(20,'key_unreachable',['token']);
 tokenMode='throw';await fails(25,'key_unreachable',['token']);
 tokenMode='ok';listMode='down';await fails(29,'mailbox_unreachable',['token','list']);
 assert.equal(alerts.length,alertsBefore);assert.deepEqual(await status(),{reads:true,checked:good,stuck:0});
 // The store's own alert channel is not set up in this fixture: nothing is sent, so the alert is tried again.
 listMode='refused';clock=good+30*MINUTE;r=await run({deps:{alert:undefined}});assert.equal(r.error,'mailbox_refused');assert.equal(state().alerted,null);assert.equal(strays,0);
 r=await fails(35,'mailbox_refused',['token','list']);assert.equal(alerts.length,alertsBefore+1);assert(alerts.at(-1).includes('The mailbox key no longer opens the mailbox.'));assert(!alerts.at(-1).includes('@'));assert.equal(state().alerted,clock);
 await fails(40,'mailbox_refused',['token','list']);assert.equal(alerts.length,alertsBefore+1);
 listMode='ok';clock=good+45*MINUTE;r=await run();assert.equal(r.error,null);assert.equal(r.saved,1);assert.equal(only('patient@example.invalid').status,'new');
 s=state();assert.equal(s.alerted,null);assert.equal(s.checked,clock);assert.equal(s.since,clock);

 // One email the mailbox will not hand over is tried again without holding up the others, shows on the desk after
 // three tries, and is then tried less often.
 const flaky=gmail({from:'Flaky <flaky@example.invalid>',subject:'Flaky',body:'Please read me eventually.'});
 const fine=gmail({from:'Fine <fine@example.invalid>',subject:'Fine',body:'Read me now.'});
 failing.set(flaky.id,{status:500});const bookmark=state().since;
 r=await next();assert.equal(r.error,null);assert.equal(r.saved,1);assert.equal(r.waiting,1);assert.equal(r.stuck,0);assert.deepEqual({...outcome(flaky)},{outcome:'retry',attempts:1});
 assert.equal(only('fine@example.invalid').status,'new');assert.equal(state().since,bookmark,'The bookmark waits for the email that is still missing');assert.equal(state().checked,clock);
 r=await next();assert.equal(outcome(flaky).attempts,2);assert.equal(r.stuck,0);
 r=await next();assert.equal(outcome(flaky).attempts,3);assert.equal(r.stuck,1);assert.deepEqual(await status(),{reads:true,checked:clock,stuck:1});
 r=await next();assert.equal(outcome(flaky).attempts,4);
 failing.delete(flaky.id);
 r=await next();assert.equal(reads(),0,'After four tries it waits ten minutes');assert.equal(r.waiting,1);assert.equal(r.stuck,1);
 clock+=MINUTE;r=await next();assert.equal(r.saved,1);assert.equal(r.waiting,0);assert.equal(r.stuck,0);assert.equal(only('flaky@example.invalid').status,'new');assert.equal(state().since,clock);assert.deepEqual(await status(),{reads:true,checked:clock,stuck:0});

 // A usage limit is not the email's fault: no try is counted, the run is not a full read, and it is read later.
 const limited=gmail({from:'Limited <limited@example.invalid>',subject:'Limit',body:'Counted later.'});
 const held=state().checked,quiet=alerts.length;
 failing.set(limited.id,{status:429,body:{error:{code:429,status:'RESOURCE_EXHAUSTED'}}});
 r=await next();assert.equal(r.error,'mailbox_unreachable');assert.equal(outcome(limited),undefined);assert.equal(r.waiting,1);assert.equal(state().checked,held);
 failing.set(limited.id,{status:403,body:{error:{code:403,status:'PERMISSION_DENIED',errors:[{reason:'rateLimitExceeded'}]}}});
 r=await next();assert.equal(r.error,'mailbox_unreachable');assert.equal(outcome(limited),undefined);
 failing.set(limited.id,{status:403,body:{error:{code:403,status:'PERMISSION_DENIED',message:'Request had insufficient authentication scopes.'}}});
 r=await next();assert.equal(r.error,'mailbox_refused');assert.equal(outcome(limited),undefined);assert.equal(state().checked,held);assert.equal(alerts.length,quiet);
 failing.delete(limited.id);r=await next();assert.equal(r.error,null);assert.equal(r.saved,1);assert.equal(state().checked,clock);
 // An email deleted for good before it could be read is finished. A garbled answer is tried again.
 const gone=gmail({from:'Gone <gone@example.invalid>',subject:'Gone',body:'Deleted for good'});
 const garbled=gmail({from:'Garbled <garbled@example.invalid>',subject:'Garbled',body:'Arrives on the second try.'});
 failing.set(gone.id,{status:404});failing.set(garbled.id,()=>json({id:garbled.id,internalDate:'not a time'}));
 r=await next();assert.equal(outcome(gone).outcome,'gone');assert.equal(outcome(garbled).outcome,'retry');assert.equal(r.waiting,1);
 failing.delete(garbled.id);r=await next();assert.equal(r.saved,1);assert.equal(r.waiting,0);assert.equal(from('gone@example.invalid').length,0);

 // Many emails at once: the list is read page by page, a run takes a bounded number, oldest first, and nothing is skipped.
 pageSize=10;const crowd=[];for(let i=0;i<30;i++)crowd.push(gmail({from:`Crowd ${i} <crowd${i}@example.invalid>`,subject:`Crowd question ${i}`,body:`Question number ${i} about delivery times.`}));
 const crowdBookmark=state().since;
 r=await next();assert.equal(r.read,12);assert.equal(r.saved,12);assert.equal(r.waiting,18);assert(lastCalls.filter(c=>c.kind==='list').length>=5,'The list was read page by page');
 assert(crowd.slice(0,12).every(m=>outcome(m)?.outcome==='saved')&&crowd.slice(12).every(m=>!outcome(m)),'The oldest twelve go first');assert.equal(state().since,crowdBookmark);
 r=await next();assert.equal(r.saved,12);assert.equal(r.waiting,6);
 r=await next();assert.equal(r.saved,6);assert.equal(r.waiting,0);assert.equal(state().since,clock);assert.equal(requests().filter(q=>/^crowd\d+@/.test(q.data.email)).length,30);
 // More mail than one check can list: the newest part is still read, and the run does not count as a full read.
 pageSize=2;const newest=gmail({from:'Newest <newest@example.invalid>',subject:'Newest',body:'The newest email is still read.'});const full=state();
 r=await next();assert.equal(r.error,'too_much_mail');assert.equal(lastCalls.filter(c=>c.kind==='list').length,10);assert.equal(outcome(newest).outcome,'saved');assert.equal(state().checked,full.checked);assert.equal(state().since,full.since);
 pageSize=0;r=await next();assert.equal(r.error,null);assert.equal(state().checked,clock);

 // A second reader with no memory of its own (a computer's bridge, or this reader after its notes are lost) files
 // nothing twice: no new request, no second copy in a conversation, no second answer, no second staff alert.
 const count=()=>({requests:requests().length,texts:requests().map(q=>q.data.message).join('\u0001'),statuses:requests().map(q=>q.status).join(','),alerts:sends.length,answers:sql.prepare('SELECT COUNT(*) n FROM request_external_replies').get().n,conversation:sql.prepare('SELECT COUNT(*) n FROM request_reply_messages').get().n});
 const settled=count();sql.exec('DELETE FROM mailbox_reader_seen;DELETE FROM mailbox_reader_state;');
 let passes=0;do{r=await next();passes++;assert.equal(r.error,null);assert.equal(r.saved,0);assert.equal(r.joined,0);assert.equal(r.answered,0);}while(r.waiting&&passes<20);
 assert.equal(r.waiting,0);assert(passes>3,'It took several bounded runs');assert.deepEqual(count(),settled);

 // Turned off, the store stops reading. Turned on again later, it starts from that moment: what arrived in
 // between belongs to whoever read the mailbox meanwhile.
 setting('mailbox_read_v1',{mode:'bridge'});const between=gmail({from:'While Off <whileoff@example.invalid>',subject:'While it was off',body:'Sent while the store was not reading.',at:clock+MINUTE});
 r=await next();assert.equal(r.ran,false);assert.deepEqual(kinds(),[]);
 setting('mailbox_read_v1',{mode:'store',since:clock});assert.deepEqual(await status(),{reads:true,checked:clock,stuck:0});const restarted=clock;
 const after=gmail({from:'After Switch <afterswitch@example.invalid>',subject:'After the switch',body:'Sent after it was turned on again.',at:clock+MINUTE});
 r=await next();assert.equal(r.error,null);assert.equal(state().started,restarted);assert.equal(outcome(between).outcome,'before_start');assert.equal(from('whileoff@example.invalid').length,0);assert.equal(only('afterswitch@example.invalid').status,'new');
 assert.equal(r.listed,2,'Only mail from around the new start is looked at');
 // A switch-on moment that has not come yet (a wrong value) cannot push the start forward run after run: mail is
 // still filed, and the desk goes on showing the last full read.
 setting('mailbox_read_v1',{mode:'store',since:clock+30*MINUTE});const kept=state().started;
 const soon=gmail({from:'Soon <soon@example.invalid>',subject:'Soon',body:'Sent before a start that has not come yet.',at:clock+MINUTE});
 r=await next();assert.equal(r.error,null);assert.equal(state().started,kept);assert.equal(only('soon@example.invalid').status,'new');
 assert.deepEqual(await reader.mailboxReaderStatus(env,clock),{reads:true,checked:clock,stuck:0});
 r=await next();assert.equal(state().started,kept);assert.equal(r.saved,0);
 // Once that moment has passed it is an ordinary new start, and nothing already filed is filed again.
 clock+=30*MINUTE;const later=gmail({from:'Later <later@example.invalid>',subject:'Later',body:'Sent after that start.'});
 r=await run();assert.equal(r.error,null);assert(state().started>kept);assert.equal(r.saved,1);assert.equal(only('later@example.invalid').status,'new');assert.equal(from('soon@example.invalid').length,1);

 // An email a computer hands over (owner, Dec 11 2026). While the store reads its own mailbox it reads that email
 // itself, straight from the mailbox, and files it as its own run would. An email its rules leave off the desk
 // stays off it, whoever brings it (Dec 13 2026). What the store has not ruled on is handed back, to be filed as
 // the computer gave it: exactly what happened to every hand-over before this change.
 clock+=10*MINUTE;
 const started=state().started,switchOn={mode:'store',since:started};setting('mailbox_read_v1',switchOn);
 const handedOver=(m,o={})=>({account:'contact@trybiomod.com',messageId:m.id,threadId:m.threadId,from:o.from||'computer-saw@example.invalid',name:'As The Computer Saw It',subject:o.subject||'As the computer saw it',body:o.body||'What the computer saw.',receivedAt:o.receivedAt??Number(m.internalDate)});
 const hand=async(list,o={})=>{const start=calls.length;const out=await reader.fileHandedOver(o.env||env,list,{fetch:google,now:()=>clock});lastCalls=calls.slice(start);return out;};
 const byComputer=()=>sql.prepare("SELECT COUNT(*) n FROM change_events WHERE actor='Jarvis mailbox import'").get().n,byStore=()=>sql.prepare("SELECT COUNT(*) n FROM change_events WHERE actor='Store mailbox reader'").get().n;
 const noted=()=>sql.prepare('SELECT COUNT(*) n FROM mailbox_reader_seen').get().n;
 const withFile=gmail({from:'Price Asker <prices@example.invalid>',subject:'Price list',payload:{mimeType:'multipart/mixed',filename:'',parts:[{mimeType:'text/plain',filename:'',body:{data:b64('Here is the list we talked about.')}},{mimeType:'application/pdf',filename:'prices.pdf',body:{attachmentId:'h1',size:60000}}]}});
 let computerBefore=byComputer(),storeBefore=byStore(),staffAlerts=sends.length;
 let got=await hand([handedOver(withFile)]);
 assert.deepEqual(got,{left:[],saved:1,joined:0});assert.deepEqual(kinds(),['token','message'],'One key exchange and one read of that one email');
 assert.equal(only('prices@example.invalid').data.message,'Here is the list we talked about.\n\n[File attached: prices.pdf. Open the email in the store mailbox to see it.]','The store\'s own reading, with the file named');
 assert.equal(only('prices@example.invalid').data.name,'Price Asker');assert.equal(only('prices@example.invalid').data.subject,'Price list');assert.equal(only('prices@example.invalid').status,'new');
 assert.equal(from('computer-saw@example.invalid').length,0,'Nothing of what the computer sent is stored');
 assert.equal(byComputer(),computerBefore,'The change history does not name a computer');assert(byStore()>storeBefore,'The change history names the store');
 assert.equal(outcome(withFile).outcome,'saved');assert.equal(outcome(withFile).attempts,1);assert.equal(sends.length,staffAlerts+1,'Staff are alerted once');
 // The five-minute run meets it afterwards: it is not read again, and nothing is filed or alerted twice.
 r=await next();assert.equal(r.error,null);assert.equal(r.saved,0);assert.equal(reads(),0);assert.equal(from('prices@example.invalid').length,1);assert.equal(sends.length,staffAlerts+1);
 // Handed over again by a computer that does not remember: the mailbox is not asked, and the desk's own check files nothing twice.
 got=await hand([handedOver(withFile)]);assert.equal(got.left.length,1);assert.equal(got.saved,0);assert.deepEqual(kinds(),[]);
 assert.deepEqual(await inbox.recordMailboxInquiries(env,got.left),{ok:true,saved:0,joined:0});assert.equal(from('computer-saw@example.invalid').length,0);
 // The mailbox address is matched the way the desk's door matches it.
 const spelled=gmail({from:'Spelled <spelled@example.invalid>',subject:'Spelled',body:'Address in capitals.'});
 got=await hand([{...handedOver(spelled),account:' Contact@TryBiomod.com '}]);assert.deepEqual(got,{left:[],saved:1,joined:0});assert.equal(only('spelled@example.invalid').data.message,'Address in capitals.');
 // A forwarded email keeps the part it forwards, which a computer's version cut away.
 const fwd=gmail({from:'Forwarding Buyer <fwdbuyer@example.invalid>',subject:'Fwd: Quote',body:'See below.\n\n---------- Forwarded message ---------\nFrom: Supplier <supplier@example.invalid>\nSubject: Quote\n\nThe quote is attached.'});
 got=await hand([handedOver(fwd,{body:'See below.'})]);assert.deepEqual(got,{left:[],saved:1,joined:0});assert(only('fwdbuyer@example.invalid').data.message.includes('The quote is attached.'));

 // Through the door a computer really uses. The answer has the same shape as before.
 const replies=require(path.join(root,'lib/request-replies.ts'));
 const mailProvider=global.fetch;global.fetch=async(url,init)=>/^https:\/\/(?:oauth2|gmail)\.googleapis\.com\//.test(String(url))?google(url,init):mailProvider(url,init);
 const door=async messages=>{const start=calls.length;try{return await replies.handleReplyBridge(env,{action:'mailbox_inquiries',messages});}finally{lastCalls=calls.slice(start);}};
 const viaDoor=gmail({from:'Door Buyer <door@example.invalid>',subject:'Through the door',threadId:'thread-door',body:'Sent to the mailbox.'});
 computerBefore=byComputer();
 assert.deepEqual(await door([handedOver(viaDoor)]),{ok:true,saved:1,joined:0});assert.deepEqual(kinds(),['token','message']);
 assert.equal(only('door@example.invalid').data.message,'Sent to the mailbox.');assert.equal(from('computer-saw@example.invalid').length,0);assert.equal(byComputer(),computerBefore);
 // A second email in a conversation still waiting for an answer joins it, read by the store as well.
 const doorAgain=gmail({from:'Door Buyer <door@example.invalid>',subject:'Re: Through the door',threadId:'thread-door',body:'One more thing: it was the blue box.'});
 assert.deepEqual(await door([handedOver(doorAgain)]),{ok:true,saved:0,joined:1});assert(only('door@example.invalid').data.message.includes('One more thing: it was the blue box.'));assert.equal(outcome(doorAgain).outcome,'joined');
 // Handed over once more: the mailbox is not asked, the email goes back to the door, and nothing joins twice.
 const joinedOnce=only('door@example.invalid').data.message;
 assert.deepEqual(await door([handedOver(doorAgain)]),{ok:true,saved:0,joined:0});assert.deepEqual(kinds(),[]);assert.equal(only('door@example.invalid').data.message,joinedOnce);
 got=await hand([handedOver(doorAgain)]);assert.equal(got.left.length,1,'An email already joined is the door\'s to check, as before');
 // One hand-over with an email the store files and one it leaves (sent before the switch-on): both reach the desk.
 const mixed=gmail({from:'Mixed New <mixednew@example.invalid>',subject:'New one',body:'Read by the store.'});
 const beforeSwitch={id:'19b00000000000a1',threadId:'thread-before-switch',internalDate:String(started-MINUTE)};
 assert.deepEqual(await door([handedOver(beforeSwitch,{from:'beforeswitch@example.invalid',body:'Written before the switch.'}),handedOver(mixed)]),{ok:true,saved:2,joined:0});
 assert.deepEqual(kinds(),['token','message'],'Only the email the store answers for is read');
 assert.equal(only('mixednew@example.invalid').data.message,'Read by the store.');assert.equal(only('beforeswitch@example.invalid').data.message,'Written before the switch.');assert(byComputer()>computerBefore,'What the store left is filed under the computer\'s name, as before');
 // A list that was never valid fails as it always did, and the mailbox is not asked.
 await assert.rejects(()=>door('not a list'),/Send at most 20 messages/);await assert.rejects(()=>door(Array.from({length:21},()=>handedOver(viaDoor))),/Send at most 20 messages/);assert.deepEqual(kinds(),[]);
 await assert.rejects(()=>door([{account:'someone@example.invalid',messageId:viaDoor.id,from:'x@example.invalid',body:'x',receivedAt:clock}]),/Invalid message/);assert.deepEqual(kinds(),[]);
 // A record the door refuses is still refused when it shares its identifier with a good one.
 const paired=gmail({from:'Paired <paired@example.invalid>',subject:'Paired',body:'The good one of the pair.'});
 await assert.rejects(()=>door([handedOver(paired),{...handedOver(paired),account:'someone@example.invalid'}]),/Invalid message/);assert.equal(only('paired@example.invalid').data.message,'The good one of the pair.');
 global.fetch=mailProvider;

 // Handed back untouched, to be filed as given.
 const untouched=async(list,why,o={})=>{const before=requests().length;const out=await hand(list,o);assert.deepEqual(out,{left:list,saved:0,joined:0},why);assert.equal(requests().length,before,why);};
 const waiting=gmail({from:'Left Alone <leftalone@example.invalid>',subject:'Left alone',body:'Still in the mailbox.'});
 let marks=noted();
 // The switch is off.
 setting('mailbox_read_v1',{mode:'bridge'});await untouched([handedOver(waiting)],'Off: nothing is read');assert.deepEqual(kinds(),[]);setting('mailbox_read_v1',switchOn);
 // Turned on again a moment ago and no run since: the reader has not taken the mailbox over yet.
 setting('mailbox_read_v1',{mode:'store',since:clock-MINUTE});await untouched([handedOver(waiting)],'Not taken over yet');assert.deepEqual(kinds(),[]);setting('mailbox_read_v1',switchOn);
 // No mailbox key.
 await untouched([handedOver(waiting)],'No key',{env:keyless});assert.deepEqual(kinds(),[]);
 // The key is refused, the mailbox is busy, or it does not answer: the five-minute run reports that, not this.
 tokenMode='revoked';await untouched([handedOver(waiting)],'Refused key');assert.deepEqual(kinds(),['token']);tokenMode='ok';
 for(const fault of [{status:401},{status:429},{status:503},{status:200,body:{id:'another-id',internalDate:String(clock)}},()=>{throw new Error('offline');}]){failing.set(waiting.id,fault);await untouched([handedOver(waiting)],'The mailbox would not give it');assert.deepEqual(kinds(),['token','message']);}
 failing.delete(waiting.id);
 // An email the mailbox does not hold.
 await untouched([handedOver({id:'19b00000000000b2',threadId:'thread-missing',internalDate:String(clock-MINUTE)})],'Not in the mailbox');assert.deepEqual(kinds(),['token','message']);
 // Sent before the switch-on, another mailbox's email, an identifier that is not one, a missing time, no text, not a record.
 await untouched([handedOver(waiting,{receivedAt:started-1}),{...handedOver(waiting),account:'someone@example.invalid'},{...handedOver(waiting),messageId:'../'+waiting.id},{...handedOver(waiting),receivedAt:undefined},{...handedOver(waiting),body:undefined},null,'text'],'Not the store\'s to read');assert.deepEqual(kinds(),[]);
 await untouched([],'An empty hand-over');assert.deepEqual(kinds(),[]);
 assert.equal(noted(),marks,'None of that left a note');assert.equal(outcome(waiting),undefined);
 // After all that the email is still read and filed normally.
 got=await hand([handedOver(waiting)]);assert.deepEqual(got,{left:[],saved:1,joined:0});assert.equal(only('leftalone@example.invalid').data.message,'Still in the mailbox.');

 // Mail the store's own rules leave off the desk stays off it when a computer hands it over (Dec 13 2026). The
 // store reads the email once, notes its ruling and does not hand it back, so the door has nothing to file.
 const listMail=gmail({from:'Deals <dealsagain@example.invalid>',subject:'Big sale again',body:'Buy now',headers:[{name:'List-Unsubscribe',value:'<https://example.invalid/u>'}]});
 const given=[handedOver(listMail,{from:'second-opinion@example.invalid',body:'A person wrote this, the computer says.'})];
 // The store allows 50 staff alerts in a day, and the suite has used them by now. The earlier ones are aged by two
 // days here, so that the alert checks below are real: an alert can be sent, and for mail ruled off the desk none is.
 sql.prepare("UPDATE coa_delivery_outbox SET created=created-2*86400000,first_attempt_at=first_attempt_at-2*86400000 WHERE purpose='request-alert'").run();
 const deskBefore=requests().length;staffAlerts=sends.length;computerBefore=byComputer();storeBefore=byStore();
 got=await hand(given);assert.deepEqual(got,{left:[],saved:0,joined:0});assert.deepEqual(kinds(),['token','message']);assert.equal(outcome(listMail).outcome,'bulk');
 assert.deepEqual(await inbox.recordMailboxInquiries(env,got.left),{ok:true,saved:0,joined:0});
 // Handed over again: the mailbox is not asked a second time, and the ruling stands.
 got=await hand(given);assert.deepEqual(got,{left:[],saved:0,joined:0});assert.deepEqual(kinds(),[],'It is not read a second time');
 // What happened on the live store: the five-minute run left a stranger's marketing email out, and a computer
 // handed the same email over hours later. Through the door the computer uses, the mailbox is not asked at all.
 const lateList=gmail({from:'Outreach <outreach@example.invalid>',subject:'Card processing for your shop',body:'Who is the best person to talk with?',headers:[{name:'List-Unsubscribe',value:'<mailto:leave@example.invalid>'}]});
 r=await next();assert.equal(r.error,null);assert.equal(r.saved,0);assert.equal(outcome(lateList).outcome,'bulk');assert.equal(outcome(lateList).attempts,1);clock+=20*MINUTE;
 global.fetch=async(url,init)=>/^https:\/\/(?:oauth2|gmail)\.googleapis\.com\//.test(String(url))?google(url,init):mailProvider(url,init);
 assert.deepEqual(await door([handedOver(lateList,{from:'outreach@example.invalid',subject:'Card processing for your shop',body:'Who is the best person to talk with?'})]),{ok:true,saved:0,joined:0});assert.deepEqual(kinds(),[]);
 assert.equal(outcome(lateList).attempts,1,'The reader\'s note is left as the run wrote it');
 // An automatic answer is ruled off the desk the same way.
 const awayAgain=gmail({from:'Away Again <awayagain@example.invalid>',subject:'Automatic reply: Price list',body:'I am out of the office.',headers:[{name:'Auto-Submitted',value:'auto-replied'}]});
 assert.deepEqual(await door([handedOver(awayAgain,{from:'awayagain@example.invalid',body:'I am out of the office.'})]),{ok:true,saved:0,joined:0});assert.deepEqual(kinds(),['token','message']);assert.equal(outcome(awayAgain).outcome,'automated');
 assert.equal(requests().length,deskBefore,'None of it reached the desk');
 for(const sender of ['second-opinion@example.invalid','dealsagain@example.invalid','outreach@example.invalid','awayagain@example.invalid'])assert.equal(from(sender).length,0);
 assert.equal(sends.length,staffAlerts,'Nobody is alerted');assert.equal(byComputer(),computerBefore,'The change history gains no entry under a computer\'s name');assert.equal(byStore(),storeBefore,'Nor under the store\'s');
 // List mail from somebody who is already a customer is a customer writing in: the store files it itself.
 const listFromCustomer=gmail({from:'Price Asker <prices@example.invalid>',subject:'Sent through a list tool',threadId:'thread-prices-list',body:'One more question about the list.',headers:[{name:'List-Unsubscribe',value:'<mailto:leave@example.invalid>'}]});
 assert.deepEqual(await door([handedOver(listFromCustomer,{from:'prices@example.invalid',body:'As the computer saw it.'})]),{ok:true,saved:1,joined:0});assert.equal(outcome(listFromCustomer).outcome,'saved');
 assert.deepEqual(from('prices@example.invalid').map(row=>row.data.message).slice(-1),['One more question about the list.'],'The store\'s own reading of it');assert.equal(sends.length,staffAlerts+1,'Staff are alerted to it');
 // One hand-over with all three kinds: an email the store files, one it rules off the desk, and one that is not
 // the store's to rule on (sent before the switch-on). The first and the last reach the desk. The middle one does not.
 const mixedNew=gmail({from:'Mixed Again <mixedagain@example.invalid>',subject:'New again',body:'Read by the store again.'});
 const mixedList=gmail({from:'News <newsagain@example.invalid>',subject:'This week',body:'Our newsletter.',headers:[{name:'List-Id',value:'<news.example.invalid>'}]});
 const beforeAgain={id:'19b00000000000a3',threadId:'thread-before-again',internalDate:String(started-MINUTE)};
 computerBefore=byComputer();
 assert.deepEqual(await door([handedOver(mixedList,{from:'newsagain@example.invalid',body:'The newsletter, as the computer saw it.'}),handedOver(beforeAgain,{from:'beforeagain@example.invalid',body:'Written before the switch, again.'}),handedOver(mixedNew)]),{ok:true,saved:2,joined:0});
 assert.deepEqual(kinds(),['token','message','message']);assert.equal(outcome(mixedList).outcome,'bulk');assert.equal(outcome(mixedNew).outcome,'saved');
 assert.equal(only('mixedagain@example.invalid').data.message,'Read by the store again.');assert.equal(only('beforeagain@example.invalid').data.message,'Written before the switch, again.');assert.equal(from('newsagain@example.invalid').length,0);
 assert(byComputer()>computerBefore,'What is not the store\'s to rule on is filed under the computer\'s name, as before');
 // A record the door refuses is still refused when it shares its identifier with an email ruled off the desk.
 await assert.rejects(()=>door([handedOver(lateList),{...handedOver(lateList),account:'someone@example.invalid'}]),/Invalid message/);assert.equal(from('computer-saw@example.invalid').length,0);
 global.fetch=mailProvider;

 // An email already on the desk as a computer gave it (filed while the mailbox could not be reached, say): the
 // store reads it once, has nothing to add, and hands it back. The door changes nothing, and it is not read again.
 const filedAsGiven=gmail({from:'As Given <asgiven@example.invalid>',subject:'As given',body:'The store\'s own reading.'});
 const asGiven=[handedOver(filedAsGiven,{from:'asgiven@example.invalid',body:'The computer\'s reading.'})];
 tokenMode='down';got=await hand(asGiven);assert.deepEqual(got,{left:asGiven,saved:0,joined:0});tokenMode='ok';
 assert.deepEqual(await inbox.recordMailboxInquiries(env,got.left),{ok:true,saved:1,joined:0});assert.equal(only('asgiven@example.invalid').data.message,'The computer\'s reading.');
 got=await hand(asGiven);assert.deepEqual(got,{left:asGiven,saved:0,joined:0});assert.deepEqual(kinds(),['token','message']);assert.equal(outcome(filedAsGiven).outcome,'nothing');
 assert.deepEqual(await inbox.recordMailboxInquiries(env,got.left),{ok:true,saved:0,joined:0});assert.equal(only('asgiven@example.invalid').data.message,'The computer\'s reading.','What is on the desk is not rewritten');
 got=await hand(asGiven);assert.deepEqual(kinds(),[]);assert.equal(got.left.length,1);
 // A reply somebody sent from the mailbox is not a customer email: the store notes it and does not hand it back.
 const sentNote=gmail({labels:['SENT'],from:'BIOMOD <contact@trybiomod.com>',to:'Stranger Two <strangertwo@example.invalid>',subject:'A note',body:'Sent from the mailbox itself.'});
 const sentGiven=[handedOver(sentNote,{from:'contact@trybiomod.com'})];
 const beforeSent=requests().length;got=await hand(sentGiven);assert.deepEqual(got,{left:[],saved:0,joined:0});assert.equal(outcome(sentNote).outcome,'sent');assert.equal(requests().length,beforeSent);
 // The same for a draft, an email with no sender and the store's own mail, whatever the computer made of them.
 for(const [message,ruling] of [[gmail({labels:['DRAFT'],from:'BIOMOD <contact@trybiomod.com>',subject:'Unfinished',body:'A draft.'}),'draft'],[gmail({from:'Nobody',subject:'No sender',body:'From nowhere.'}),'no_sender'],[gmail({from:'BIOMOD <contact@trybiomod.com>',subject:'Our own',body:'From the store itself.'}),'own']]){
  got=await hand([handedOver(message,{from:'looks-real-'+ruling.replace('_','-')+'@example.invalid',body:'A customer email, the computer says.'})]);assert.deepEqual(got,{left:[],saved:0,joined:0},ruling);
  assert.equal(outcome(message).outcome,ruling);assert.equal(from('looks-real-'+ruling.replace('_','-')+'@example.invalid').length,0);assert.equal(requests().length,beforeSent,ruling);
 }
 // Not rulings, so still handed back and filed as the computer gave them. An email the mailbox itself dates before
 // the switch-on, whatever time the computer gives it, belongs to whoever read the mailbox until then.
 const datedBefore=gmail({from:'Dated Before <datedbefore@example.invalid>',subject:'Dated before',body:'The mailbox dates this before the switch.',at:started-MINUTE});
 const datedGiven=[handedOver(datedBefore,{from:'datedbefore@example.invalid',body:'Dated before, as the computer saw it.',receivedAt:started+MINUTE})];
 got=await hand(datedGiven);assert.deepEqual(got,{left:datedGiven,saved:0,joined:0});assert.deepEqual(kinds(),['token','message']);assert.equal(outcome(datedBefore).outcome,'before_start');
 assert.deepEqual(await inbox.recordMailboxInquiries(env,got.left),{ok:true,saved:1,joined:0});assert.equal(only('datedbefore@example.invalid').data.message,'Dated before, as the computer saw it.');
 got=await hand(datedGiven);assert.deepEqual(got,{left:datedGiven,saved:0,joined:0});assert.deepEqual(kinds(),[]);
 // An email the five-minute run has not managed to read yet, and one deleted from the mailbox for good before it
 // could be read: the store never saw either, so the computer's copy is the one that reaches the desk.
 const unread=gmail({from:'Unread <unread@example.invalid>',subject:'Unread',body:'The mailbox keeps this one back.'});
 const deleted=gmail({from:'Deleted <deleted@example.invalid>',subject:'Deleted',body:'Deleted for good before it was read.'});
 failing.set(unread.id,{status:500});failing.set(deleted.id,{status:404});
 r=await next();assert.equal(r.error,null);assert.equal(outcome(unread).outcome,'retry');assert.equal(outcome(deleted).outcome,'gone');
 const neverSeen=[handedOver(unread,{from:'unread@example.invalid',body:'Unread, as the computer saw it.'}),handedOver(deleted,{from:'deleted@example.invalid',body:'Deleted, as the computer saw it.'})];
 got=await hand(neverSeen);assert.deepEqual(got,{left:neverSeen,saved:0,joined:0});assert.deepEqual(kinds(),['token','message'],'Only the one still waiting is asked for');assert.equal(outcome(unread).outcome,'retry');
 assert.deepEqual(await inbox.recordMailboxInquiries(env,got.left),{ok:true,saved:2,joined:0});
 assert.equal(only('unread@example.invalid').data.message,'Unread, as the computer saw it.');assert.equal(only('deleted@example.invalid').data.message,'Deleted, as the computer saw it.');
 // When the mailbox gives the waiting one at last, the run has nothing to add and what is on the desk stays as it is.
 failing.delete(unread.id);r=await next();assert.equal(r.error,null);assert.equal(r.saved,0);assert.equal(r.waiting,0);assert.equal(outcome(unread).outcome,'nothing');assert.equal(only('unread@example.invalid').data.message,'Unread, as the computer saw it.');
 // A mailbox that stops answering part-way is not asked again in the same hand-over: what it already gave is
 // filed by the store, and the rest is handed back at once.
 const six=Array.from({length:6},(_,i)=>gmail({from:'Six '+i+' <six'+i+'@example.invalid>',subject:'Six '+i,body:'Six number '+i+'.'}));
 const sixGiven=six.map((m,i)=>handedOver(m,{from:'six-as-given-'+i+'@example.invalid'}));
 failing.set(six[1].id,()=>{throw new Error('offline');});
 got=await hand(sixGiven);assert.equal(reads(),4,'The second group is not asked for');assert.equal(got.saved,3);assert.deepEqual(got.left,[sixGiven[1],sixGiven[4],sixGiven[5]]);
 failing.delete(six[1].id);
 for(const i of [0,2,3])assert.equal(only('six'+i+'@example.invalid').data.message,'Six number '+i+'.');
 assert.deepEqual(await inbox.recordMailboxInquiries(env,got.left),{ok:true,saved:3,joined:0});for(const i of [1,4,5])assert.equal(from('six-as-given-'+i+'@example.invalid').length,1);

 // More than the store reads in one hand-over: the first eight are read, the rest are handed back as given.
 const many=Array.from({length:10},(_,i)=>gmail({from:'Cap '+i+' <cap'+i+'@example.invalid>',subject:'Cap '+i,body:'Email number '+i+'.'}));
 const manyGiven=many.map((m,i)=>handedOver(m,{from:'cap-as-given-'+i+'@example.invalid'}));
 got=await hand(manyGiven);assert.equal(reader.HANDED_OVER_MAX,8);assert.equal(got.saved,8);assert.equal(got.left.length,2);assert.equal(reads(),8);assert.equal(kinds().filter(k=>k==='token').length,1);
 assert.deepEqual(got.left,manyGiven.slice(8));for(let i=0;i<8;i++)assert.equal(only('cap'+i+'@example.invalid').data.message,'Email number '+i+'.');
 assert.deepEqual(await inbox.recordMailboxInquiries(env,got.left),{ok:true,saved:2,joined:0});assert.equal(from('cap-as-given-8@example.invalid').length,1);assert.equal(from('cap-as-given-9@example.invalid').length,1);
 // The same email handed over twice in one list is read once.
 const twice=gmail({from:'Twice <twice@example.invalid>',subject:'Twice',body:'Only once, please.'});
 got=await hand([handedOver(twice),handedOver(twice)]);assert.deepEqual(got,{left:[],saved:1,joined:0});assert.equal(reads(),1);assert.equal(from('twice@example.invalid').length,1);
 // The run after all of this finds nothing left to do, and the reader's own state was never touched by a hand-over.
 r=await next();assert.equal(r.error,null);assert.equal(r.saved,0);assert.equal(r.waiting,0);assert.equal(state().started,started);

 // The whole test: the mailbox provider was only ever read, nothing else was reached, and no customer was emailed.
 assert(calls.length>80);
 for(const c of calls){if(c.kind==='token'){assert.equal(c.method,'POST');assert.equal(c.url,'https://oauth2.googleapis.com/token');}else{assert.equal(c.method,'GET');assert(c.url.startsWith('https://gmail.googleapis.com/gmail/v1/users/me/messages'));}}
 assert.equal(strays,0);assert(sends.length>40);assert(sends.every(m=>m.to.length===1&&m.to[0]==='support@example.invalid'),'Only staff alerts were sent');
 assert(clock<Date.now(),'The fixture clock stayed in the past');

 // The pure parts.
 assert.equal(reader.decodeEntities('&amp;&lt;&#65;&#x42;&nbsp;&unknown;&#xD800;&Eacute'),'&<AB &unknown; &Eacute');
 assert.equal(reader.latin1(Uint8Array.from([0x43,0x61,0x66,0xe9,0x20,0x80,0x93])),'Caf\u00e9 \u20ac\u201c');
 assert.equal(reader.htmlToText('a<b>c</b> 1 < 2 and 3 > 2'),'ac 1 < 2 and 3 > 2');
 assert.equal(reader.htmlToText('<div>One</div><!-- hidden --><div>Two<script>alert(1)</script></div><table><tr><td>A</td><td>B</td></tr></table>'),'One\nTwo\nA B');
 assert.equal(reader.htmlToText('<p>Top</p><blockquote><p>Quoted one</p><p>Quoted two</p></blockquote><p>Under</p>'),'Top\n\n> Quoted one\n\n> Quoted two\n\nUnder');
 assert.equal(reader.htmlToText('<head><meta charset="utf-8"><body>Body with an unclosed head</body>'),'Body with an unclosed head');
 const began=Date.now();
 for(const hostile of ['<'.repeat(400000),'<a '.repeat(150000)+'>','<!--'.repeat(100000),'<style>'.repeat(60000),('<'+'x'.repeat(50)+' ').repeat(8000),'</'.repeat(200000),'<blockquote>'.repeat(50000),'&'.repeat(300000),'<script>'+'</'.repeat(200000)])assert.equal(typeof reader.htmlToText(hostile),'string');
 assert(Date.now()-began<5000,'Hostile markup is read in one pass');
 assert.equal(reader.customerText('> Did it arrive?\n> Thanks\n\nYes, it came today.'),'Yes, it came today.');
 assert.equal(reader.customerText('On Mon, Nov 30, 2026 at 9:00 AM Store <contact@trybiomod.com>\nwrote:\n> old\n\nMy answer'),'My answer');
 assert.equal(reader.customerText('On Tuesday I ordered two\nand the site wrote: error 5\nPlease help'),'On Tuesday I ordered two\nand the site wrote: error 5\nPlease help','A customer\'s own sentence is kept');
 assert.equal(reader.customerText('> only quoted'),'(This email adds no new text. It quotes an earlier message.)');
 assert.equal(reader.customerText(''),'(This email has no text.)');
 assert.equal(reader.customerText('Hello',['a.pdf']),'Hello\n\n[File attached: a.pdf. Open the email in the store mailbox to see it.]');
 assert.equal(reader.customerText('',['a','b','c','d','e','f','g']),'(This email has no text.)\n\n[Files attached: a, b, c, d, e and 2 more. Open the email in the store mailbox to see them.]');
 const long=reader.customerText('word '.repeat(4000),['proof.pdf']);assert(long.length<=5000);assert(long.endsWith('[File attached: proof.pdf. Open the email in the store mailbox to see it.]'));
 sql.close();
 console.log('PASS: the store reads its own mailbox with no computer on. Off by default; a customer email becomes one attributed desk request with the customer\'s own words and one staff alert; nothing is read or filed twice, by this reader or alongside a computer\'s bridge; drafts, the store\'s own mail, automatic mail and list mail stay out; web-page mail, other alphabets, files, replies under the quote and forwards keep their text; the spam folder never hides a customer; a reply sent from the mailbox marks its request answered; a refused key, a silent mailbox, a usage limit and a single unreadable email are retried without skipping anything and the owner hears once; a backlog is read in bounded runs, oldest first; switching it on again starts from that moment; an email a computer hands over is read and filed by the store itself, an email the store\'s rules leave off the desk stays off it whoever brings it, and whatever the store has not ruled on is handed back to be filed as given. The mailbox is only ever read. Synthetic records, local stand-ins, no network.');
})().catch(e=>{console.error(e);process.exitCode=1;});
