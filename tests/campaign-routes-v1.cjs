// Actual form handlers and D1 statements. External providers are forbidden or isolated stubs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
require.extensions['.ts']=(m,file)=>m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:9,module:1}}).outputText,file);
const root=path.resolve(__dirname,'..'),sqlite=new DatabaseSync(':memory:');
for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sqlite.exec(fs.readFileSync('drizzle/'+f,'utf8'));
const db={prepare(sql){let args=[];return{bind(...v){args=v;return this},async run(){return{meta:{changes:sqlite.prepare(sql).run(...args).changes}}},async first(){return sqlite.prepare(sql).get(...args)||null},async all(){return{results:sqlite.prepare(sql).all(...args)}}}}};
const now=Date.now(),tags={source:'linkedin',medium:'organic_social',campaign:'dec2026_audience_to_inquiry',content:'bm01_lot_before_label',landedAt:now};
let failedAuth=false;const runtime={database:()=>db,runtime:()=>({DB:db}),timestamp:()=>now,uid:()=>crypto.randomUUID(),parse:(s,f)=>s?JSON.parse(s):f,run:async(sql,...v)=>db.prepare(sql).bind(...v).run()};
const deps={
 'zod':require('zod'),'next/server':{after:()=>{},NextResponse:{json:(v,init)=>Response.json(v,init)}},'next/headers':{cookies:async()=>({set:()=>{}})},
 '@/lib/runtime':runtime,'@/lib/campaign-attribution':require('../lib/campaign-attribution.ts'),'@/lib/campaign-conversions':require('../lib/campaign-conversions.ts'),
 '@/lib/email-offer':require('../lib/email-offer.ts'),'@/lib/checkout-contact':require('../lib/checkout-contact.ts'),
 '@/lib/auth':{customer:async()=>null,rateLimit:async()=>{},authCall:async()=>{if(failedAuth)throw Error('Isolated registration rejected');return{user:{id:'fixture-user'}}}},
 '@/lib/commerce':{validateLines:x=>x},'@/lib/store-api/shared':{j:(v,s=200)=>Response.json(v,{status:s}),str:(v)=>require('zod').z.string().min(1).parse(v)},
 '@/lib/store-api/contact-capture':{captureContact:async()=>{}},'@/lib/coa-delivery':{normalizeLot:()=>'',hasInvalidLabelLot:()=>false},
 '@/lib/coa-outbox':{enqueueCoaRequest:async()=>{},enqueueRequestAlert:async()=>{}},'@/lib/change-history':{withAuditDb:x=>x},
 '@/lib/auth-return':{safeAuthReturn:()=>'/account'},
};
function load(file){const filename=path.join(root,file),m=new Module(filename,module);m.filename=filename;m.paths=Module._nodeModulePaths(root);m.require=id=>deps[id]||new Proxy({},{get:(_,key)=>key==='__esModule'?true:()=>{throw Error('Unexpected dependency '+id+':'+String(key))}});m._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{target:9,module:1}}).outputText,filename);return m.exports;}
const {inquiryWrite}=load('lib/store-api/inquiry-write.ts'),{authWrite}=load('lib/store-api/auth-write.ts'),{checkoutWrite}=load('lib/store-api/checkout-write.ts'),{readWriteBody}=load('lib/store-api/write-input.ts');
function req(body,headers={}){const r=new Request('https://fixture.invalid/api/store/contact',{method:'POST',headers:{origin:'https://fixture.invalid','content-type':'application/json',...headers},body:JSON.stringify(body)});r.nextUrl=new URL(r.url);return r;}
const session={id:'00000000-0000-4000-8000-000000000001',cart:'[{"id":1,"quantity":1}]'};
async function invoke(handler,action,body,headers={}){const r=req(body,headers),parsed=await readWriteBody(r);assert(parsed.body);return handler({req:r,action,b:parsed.body,s:session,secure:true})}
const count=kind=>sqlite.prepare('SELECT count(*) n FROM campaign_conversion_attribution WHERE kind=?').get(kind).n;
(async()=>{
 global.fetch=async()=>{throw Error('Network forbidden')};
 const contact={name:'Fixture',email:'fixture@example.invalid',subject:'Fixture supply inquiry',message:'Fixture question',marketingAttribution:tags};
 assert.equal((await invoke(inquiryWrite,'contact',contact)).status,200);assert.equal(count('contact'),1);
 await invoke(inquiryWrite,'contact',{...contact,website:'honeypot'});assert.equal(count('contact'),1);
 await invoke(inquiryWrite,'contact',contact,{'sec-gpc':'1'});assert.equal(count('contact'),1);
 await invoke(inquiryWrite,'contact',{...contact,marketingAttribution:{...tags,content:'fixture@example.invalid'}});assert.equal(count('contact'),1);
 await invoke(inquiryWrite,'email-offer',{email:'signup@example.invalid',consent:true,path:'/shop',marketingAttribution:tags});assert.equal(count('email_signup'),1);
 await invoke(inquiryWrite,'email-offer',{email:'signup@example.invalid',consent:true,path:'/shop',marketingAttribution:tags});assert.equal(count('email_signup'),1,'signup retry deduplicated');
 await invoke(inquiryWrite,'email-offer',{email:'trap@example.invalid',consent:true,company:'honeypot',marketingAttribution:tags});assert.equal(count('email_signup'),1);
 await invoke(checkoutWrite,'checkout-contact',{email:'checkout@example.invalid',phone:'2025550100',emailOptIn:true,textConsent:false,marketingAttribution:tags});assert.equal(count('checkout_contact'),1);assert.equal(count('email_signup'),2);
 await invoke(checkoutWrite,'checkout-contact',{email:'checkout@example.invalid',phone:'2025550100',emailOptIn:true,textConsent:false,marketingAttribution:tags});assert.equal(count('checkout_contact'),1);
 const registration={name:'Fixture',email:'register@example.invalid',password:'fixture-password',confirmPassword:'fixture-password',phone:'2025550100',company:'Fixture Lab',businessType:'laboratory',marketingAttribution:tags};
 await invoke(authWrite,'auth-register',registration);assert.equal(count('registration_request'),1);
 failedAuth=true;await assert.rejects(invoke(authWrite,'auth-register',{...registration,email:'failed@example.invalid'}),/rejected/);assert.equal(count('registration_request'),1);
 assert.equal((await readWriteBody(req({marketingAttribution:tags},{dnt:'1'}))).body.marketingAttribution,undefined);
 sqlite.close();console.log('PASS: real saved contact, new signup, checkout contact and registration-request paths record approved attribution; honeypots, opt-outs, failed saves and retries do not inflate it.');
})().catch(e=>{console.error(e);process.exitCode=1});
