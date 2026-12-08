// A shared preorder notice above a collection must not outlive the preorder of its products.
// Real catalog/price functions with isolated product overrides; no providers, no network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
require.extensions['.ts'] = (m,f) => m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'), {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,f);
const originalLoad = Module._load;
let overrides = [];
Module._load = function(name,parent,isMain) {
 if(name === './runtime' && parent.filename.endsWith('/lib/commerce.ts')) return {runtime:()=>({}),database:()=>({prepare:q=>({bind:()=>({first:async()=>null}),all:async()=>({results:q.includes('coa_original_reports')?[]:overrides})})}),all:async()=>overrides,one:async()=>null,setting:async(k,f)=>f,parse:(v,f)=>v?JSON.parse(v):f};
 return originalLoad.call(this,name,parent,isMain);
};
global.fetch=async()=>{throw Error('No network in isolated preorder tests');};
const {collectionPreorder}=require('../lib/preorders.ts');
const {catalog}=require('../lib/commerce.ts');
const {products}=require('../lib/catalog.ts');
const sourcePrice = new Map(products.map(p => [p.id,p.price]));
const read =file => fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const softgels = list => list.filter(p => p.categories.some(c => c.slug === 'softgels'));
const off = { enabled:false, percentOff:15, ships:'early November 2026' };
const store = (...rows) => { overrides = rows.map(([id,data]) => ({ id, data:JSON.stringify(data) })); };

(async()=>{
 // Unit behavior: the shared notice needs every orderable product on preorder.
 const pre = { activePreorder:{ percentOff:15, ships:'x', basePrice:100 }, inStock:true, purchasable:true };
 const ready = { inStock:true, purchasable:true };
 const closed = { inStock:false, purchasable:false };
 assert.equal(collectionPreorder([]),undefined,'An empty collection shows no shared notice');
 assert.equal(collectionPreorder([pre,{...pre}]),pre,'All preorder: the first product supplies the shared terms');
 assert.equal(collectionPreorder([pre,ready]),undefined,'One in-stock product removes the shared notice');
 assert.equal(collectionPreorder([ready,pre]),undefined);
 assert.equal(collectionPreorder([ready,ready]),undefined);
 assert.equal(collectionPreorder([closed,pre]),pre,'Products that cannot be ordered do not decide the notice');
 assert.equal(collectionPreorder([closed,closed]),undefined,'Nothing orderable: no shared notice');

 // Source defaults: all eight softgels start as initial-run preorders, so the collection notice shows.
 store();
 const initial = softgels(await catalog());
 assert.equal(initial.length,8);
 assert(initial.every(p => p.activePreorder),'Fixture expects the source default: every softgel on preorder');
 assert(collectionPreorder(initial),'Whole collection on preorder: shared notice shown');

 // Runtime state of December 7, 2026: six softgels released to stock, CHISEL (782) and NEXUS (780) still preorder.
 store(...[776,777,778,779,781,852].map(id => [id,{ stockQuantity:300, preorder:off }]));
 const partial = softgels(await catalog());
 assert.deepEqual(partial.filter(p => p.activePreorder).map(p => p.id).sort(),[780,782]);
 assert.equal(collectionPreorder(partial),undefined,'Partly released collection: no shared preorder notice');
 for(const p of partial.filter(p => !p.activePreorder)) { assert.equal(p.price,sourcePrice.get(p.id),p.name+' sells at its base price once released'); assert(p.inStock && p.purchasable,p.name+' stays orderable from stock'); }
 for(const p of partial.filter(p => p.activePreorder)) assert.equal(p.price,Math.round(sourcePrice.get(p.id)*0.85),p.name+' keeps its preorder price');

 // Every softgel released: no notice anywhere.
 store(...initial.map(p => [p.id,{ stockQuantity:300, preorder:off }]));
 const released = softgels(await catalog());
 assert(!released.some(p => p.activePreorder));
 assert.equal(collectionPreorder(released),undefined);

 // Both collection surfaces must use the shared rule instead of "any product is a preorder".
 const page = read('components/store/softgels.tsx'), shop = read('components/store/catalog.tsx');
 assert.match(page,/const sharedPreorder = collectionPreorder\(products\);/);
 assert.match(page,/\{sharedPreorder && <PreorderNotice product=\{sharedPreorder\}\/>\}/);
 assert.doesNotMatch(page,/products\.find\(p => p\.activePreorder\)/,'The softgel page must not show a collection notice for a single preorder');
 assert.match(shop,/<SoftgelCollectionIntro preorderProduct=\{collectionPreorder\(store\.products\.filter\(p => p\.categories\.some\(c => c\.slug === 'softgels'\)\)\)\}\/>/);
 assert.doesNotMatch(shop,/SoftgelCollectionIntro preorderProduct=\{store\.products\.find\(/);
 console.log('Collection preorder notice checks passed.');
})().catch(error=>{console.error(error);process.exit(1);});
