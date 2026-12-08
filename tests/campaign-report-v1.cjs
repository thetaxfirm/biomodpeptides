const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
require.extensions['.ts']=(m,file)=>m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:9,module:1}}).outputText,file);
const {campaignReport}=require('../lib/campaign-report.ts');
const sqlite=new DatabaseSync(':memory:');sqlite.exec(fs.readFileSync('drizzle/0048_campaign_attribution.sql','utf8'));
sqlite.exec('CREATE TABLE orders(id TEXT PRIMARY KEY,status TEXT,data TEXT,total INTEGER,payment_ref TEXT,notification_id TEXT,created INTEGER)');
let reads=0;const db={prepare(sql){reads++;let args=[];return {bind(...v){args=v;return this},async first(){return sqlite.prepare(sql).get(...args)||null},async all(){return {results:sqlite.prepare(sql).all(...args)}}}}};
const now=Date.UTC(2026,11,8,20),tags={source:'linkedin',medium:'paid_social',campaign:'dec2026_audience_to_inquiry',content:'bm_paid_video_v1',landedAt:now-1000};
function order(id,status,data,ref='payment-fixture',notice='notification-fixture',created=now-1000){sqlite.prepare('INSERT INTO orders VALUES(?,?,?,?,?,?,?)').run(id,status,typeof data==='string'?data:JSON.stringify(data),10000,ref,notice,created)}
const tagged={environment:'authorizenet:live',marketingAttribution:tags};
order('paid','paid',tagged);order('pending','pending',tagged);order('missing','paid',tagged,'',null);order('test','paid',{...tagged,internalTest:true});order('sandbox','paid',{...tagged,environment:'sandbox'});order('legacy','paid','broken json');order('pii','paid',{...tagged,marketingAttribution:{...tags,source:'fixture@example.invalid'}});order('outside','paid',tagged,'payment-fixture','notification-fixture',now-30*86400000);
sqlite.prepare('INSERT INTO campaign_conversion_attribution VALUES(?,?,?,?,?,?,?)').run('contact','fixture-hash','linkedin','paid_social',tags.campaign,tags.content,now-1000);
(async()=>{
 await assert.rejects(campaignReport({requireAdmin:async()=>{throw Error('Denied')},database:()=>db},new URLSearchParams('days=bad'),now),/Denied/);assert.equal(reads,0,'authorization before dates or database');
 const report=await campaignReport({requireAdmin:async()=>{},database:()=>db},new URLSearchParams('days=1&timeZone=America/Los_Angeles'),now);
 const live=report.orders.find(r=>r.source==='linkedin'&&r.environment==='live');
 assert.equal(live.ordersCreated,3);assert.equal(live.confirmedPaid,1);assert.equal(live.grossRecordedCents,10000);assert.equal(live.missingPaymentEvidence,1);
 assert.equal(report.orders.find(r=>r.environment==='sandbox').confirmedPaid,1,'sandbox remains separate');
 assert.equal(report.orders.reduce((s,r)=>s+r.ordersCreated,0),6,'internal test and outside cohort excluded');
 assert.equal(report.conversions[0].records,1);assert(!JSON.stringify(report).includes('fixture@'));assert(!JSON.stringify(report).includes('fixture-hash'));assert(!JSON.stringify(report).includes('payment-fixture'));
 assert.equal(report.window.timeZone,'America/Los_Angeles');assert.equal(report.window.end,now+1);
 await assert.rejects(campaignReport({requireAdmin:async()=>{},database:()=>({prepare(){throw Error('database fixture secret')}})},new URLSearchParams(),now),/Campaign report unavailable/);
 // The real protected route sends no totals on denial, invalid periods or database failure.
 const Module=require('node:module'),path=require('node:path'),filename=path.resolve('app/api/metrics/campaign-report/route.ts');let authorized=false,broken=false;
 const route=new Module(filename,module);route.filename=filename;route.paths=module.paths;
 route.require=id=>({'@/lib/auth':{requireStaff:async permission=>{assert.equal(permission,'reports:read');if(!authorized)throw Error('Denied')}},'@/lib/runtime':{database:()=>broken?{prepare(){throw Error('private fixture details')}}:db},'@/lib/campaign-report':{campaignReport},'@/lib/report-window':require('../lib/report-window.ts')}[id]);
 route._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{target:9,module:1}}).outputText,filename);
 let response=await route.exports.GET(new Request('https://fixture.invalid/api/metrics/campaign-report?days=bad'));assert.equal(response.status,403);assert.equal(response.headers.get('cache-control'),'no-store');assert.deepEqual(await response.json(),{error:'Report access required.'});
 authorized=true;const before=reads;response=await route.exports.GET(new Request('https://fixture.invalid/api/metrics/campaign-report?days=bad'));assert.equal(response.status,400);assert.equal(reads,before);
 broken=true;response=await route.exports.GET(new Request('https://fixture.invalid/api/metrics/campaign-report'));assert.equal(response.status,503);assert(!JSON.stringify(await response.json()).includes('private fixture details'));
 sqlite.close();console.log('PASS: campaign aggregates separate real payment evidence, pending, missing proof, sandbox, test and unknown records; no raw identifiers; auth first; failures not zero.');
})().catch(e=>{console.error(e);process.exitCode=1});
