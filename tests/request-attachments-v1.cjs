/* Customer files on the reply desk: the note the mailbox reader writes is read back as links, and a file is served
 * only for an email filed under that request. In-memory database with every migration; the mailbox provider is a
 * local stand-in that answers a token exchange and GET requests only. Synthetic data, no network. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {DatabaseSync}=require('node:sqlite');
const root=path.resolve(__dirname,'..');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,f);
(async()=>{
 global.fetch=async()=>{throw new Error('External calls are forbidden in this fixture');};
 const sql=new DatabaseSync(':memory:');for(const n of fs.readdirSync(path.join(root,'drizzle')).filter(n=>n.endsWith('.sql')).sort())sql.exec(fs.readFileSync(path.join(root,'drizzle',n),'utf8'));
 const db={prepare(q){const st=(v=[])=>({bind:(...n)=>st(n),first:async()=>sql.prepare(q).get(...v)||null,all:async()=>({results:sql.prepare(q).all(...v)}),run:async()=>sql.prepare(q).run(...v)});return st();}};
 const reader=require(path.join(root,'lib/mailbox-reader.ts')),note=require(path.join(root,'lib/reply-composer.ts')),files=require(path.join(root,'lib/request-attachments.ts'));

 // The note round-trips: what the reader writes is what the desk reads back.
 let split=note.splitAttachmentNote(reader.customerText('Price list attached.',['Price list.pdf']));
 assert.deepEqual(split,{text:'Price list attached.',files:['Price list.pdf'],more:0});
 split=note.splitAttachmentNote(reader.customerText('Photos',['a.jpg','b.png','c.pdf','d.pdf','e.pdf','f.pdf','g.pdf']));
 assert.deepEqual(split.files,['a.jpg','b.png','c.pdf','d.pdf','e.pdf']);assert.equal(split.more,2);assert.equal(split.text,'Photos');
 assert.deepEqual(note.splitAttachmentNote('No files here [File attached: x]'),{text:'No files here [File attached: x]',files:[],more:0});

 // Files in an email, in the reader's order; a small signature picture is not one.
 const b64=s=>Buffer.from(s).toString('base64url');
 const payload={mimeType:'multipart/mixed',parts:[{mimeType:'text/plain',body:{data:b64('Hello')}},{mimeType:'image/png',filename:'logo.png',body:{size:900,attachmentId:'logo'}},
  {mimeType:'application/pdf',filename:'Price list.pdf',body:{size:40000,attachmentId:'att-pdf'}},{mimeType:'text/html',filename:'page.html',body:{size:200,data:b64('<script>x</script>')}}]};
 assert.deepEqual(reader.customerFilesOf(payload).map(f=>f.name),['Price list.pdf','page.html']);

 const REQ='11111111-2222-4333-8444-555555555555',OTHER='99999999-2222-4333-8444-555555555555',now=Date.now();
 sql.prepare("INSERT INTO requests(id,kind,status,data,created) VALUES(?,?,?,?,?)").run(REQ,'contact','new',JSON.stringify({email:'buyer@example.invalid',message:'Hi',mailbox:{account:'contact@trybiomod.com',threadId:'t1',messageIds:['m1']}}),now);
 sql.prepare("INSERT INTO requests(id,kind,status,data,created) VALUES(?,?,?,?,?)").run(OTHER,'contact','new',JSON.stringify({email:'other@example.invalid',message:'Hi'}),now);
 sql.prepare("INSERT INTO request_reply_messages(id,request_id,direction,body,created,provider_message_id,sender,recipient) VALUES(?,?,?,?,?,?,?,?)").run('row-in',REQ,'incoming','x',now,'m2','buyer@example.invalid','contact@trybiomod.com');
 sql.prepare("INSERT INTO request_reply_messages(id,request_id,direction,body,created,provider_message_id,sender,recipient) VALUES(?,?,?,?,?,?,?,?)").run('row-out',REQ,'outgoing','x',now,'m3','contact@trybiomod.com','buyer@example.invalid');

 const calls=[];
 const google=async(url,init={})=>{const u=new URL(String(url)),method=init.method||'GET';calls.push(method+' '+u.pathname);
  if(u.href==='https://oauth2.googleapis.com/token'){assert.equal(method,'POST');return Response.json({access_token:'tok'});}
  assert.equal(method,'GET');assert.equal(init.headers.Authorization,'Bearer tok');
  const m=/^\/gmail\/v1\/users\/me\/messages\/([^/]+)(?:\/attachments\/([^/]+))?$/.exec(u.pathname);assert.ok(m,'unexpected call '+u.pathname);
  if(m[2]){assert.equal(m[1],'m1');assert.equal(m[2],'att-pdf');return Response.json({data:b64('%PDF-1.4 fixture')});}
  if(m[1]==='m1')return Response.json({id:'m1',payload});
  if(m[1]==='m2')return Response.json({id:'m2',payload:{mimeType:'multipart/mixed',parts:[{mimeType:'image/jpeg',filename:'photo.jpg',body:{size:50000,data:b64('jpegbytes')}}]}});
  return Response.json({error:'not found'},{status:404});};
 const env={DB:db,MAILBOX_GOOGLE_CLIENT_ID:'c',MAILBOX_GOOGLE_CLIENT_SECRET:'s',MAILBOX_GOOGLE_REFRESH_TOKEN:'r'};

 let file=await files.readRequestAttachment(env,{request:REQ,item:'original:'+REQ,name:'Price list.pdf',n:'0'},google);
 assert.equal(Buffer.from(file.bytes).toString(),'%PDF-1.4 fixture');assert.equal(file.type,'application/pdf');assert.ok(files.opensInBrowser(file.type));
 file=await files.readRequestAttachment(env,{request:REQ,item:'original:'+REQ,name:'page.html',n:'1'},google);
 assert.equal(Buffer.from(file.bytes).toString(),'<script>x</script>');assert.equal(files.opensInBrowser(file.type),false,'HTML must download, never render');
 file=await files.readRequestAttachment(env,{request:REQ,item:'row-in',name:'photo.jpg',n:'0'},google);
 assert.equal(Buffer.from(file.bytes).toString(),'jpegbytes');

 // Refusals: another request's item, an outgoing message, a request without mailbox mail, a name not in the email, a bad link.
 const refused=async(input,status)=>{await assert.rejects(files.readRequestAttachment(env,input,google),e=>e instanceof files.AttachmentError&&e.status===status);};
 const before=calls.length;
 await refused({request:OTHER,item:'row-in',name:'photo.jpg',n:'0'},404);
 await refused({request:REQ,item:'row-out',name:'photo.jpg',n:'0'},404);
 await refused({request:OTHER,item:'original:'+OTHER,name:'x.pdf',n:'0'},404);
 await refused({request:REQ,item:'original:'+OTHER,name:'x.pdf',n:'0'},404);
 await refused({request:'not-a-uuid',item:'row-in',name:'photo.jpg',n:'0'},400);
 assert.equal(calls.length,before,'no mailbox call for a file that does not belong to the request');
 await refused({request:REQ,item:'original:'+REQ,name:'logo.png',n:'0'},404);
 // No mailbox key: a clear answer, no call.
 await assert.rejects(files.readRequestAttachment({DB:db},{request:REQ,item:'row-in',name:'photo.jpg',n:'0'},google),e=>e.status===503);
 console.log('request attachments v1: ok');
})().catch(e=>{console.error(e);process.exit(1);});
