/* Actual StoreProvider, its shared error reporter and the actual Cart retry button.
 * A reload the visitor did not ask for (the tab shown again, a sale starting or ending,
 * the one retry after a failed first read) says nothing when a newer reload or a cart
 * change overtook it: the newer one carries the cart. A reload that really failed, and a
 * visitor's own action that was overtaken, still tell them. Isolated fixtures and a fake
 * clock; no network, orders, payments or customer data. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const ts=require('typescript');
const React=require('react');
const root=path.resolve(__dirname,'..');
const OVERTAKEN='A newer cart or account update has started. Retry to load the current details.';
const LOAD_ERROR='Account and cart access could not load. Please retry.';
const FIRST_ACTION='Saved cart is temporarily unavailable. Please refresh to try again.';
const ACCOUNT_CHANGED='Your account changed. Review your current cart before making another change.';
const OUTAGE='Isolated connection failure';
// Fake clock: the provider keeps one timer, for the next sale start or end.
const T0=Date.parse('2026-12-11T12:00:00Z');
let now=T0,nextTimer=0;
const timers=new Map();
Date.now=()=>now;
global.setTimeout=(fn,delay)=>{const id=++nextTimer;timers.set(id,{fn,at:now+delay});return id;};
global.clearTimeout=id=>timers.delete(id);
function advance(to){now=to;for(const [id,timer] of [...timers])if(timer.at<=now&&timers.has(id)){timers.delete(id);timer.fn();}}
let active,providerHost,hosts=[];
const hooks={...React,
 useId(){return 'isolated';},
 useState(initial){const h=active,i=h.cursor++;if(!(i in h.slots))h.slots[i]=typeof initial==='function'?initial():initial;return[h.slots[i],value=>{const next=typeof value==='function'?value(h.slots[i]):value;if(!Object.is(next,h.slots[i])){h.slots[i]=next;h.dirty=true;}}];},
 useRef(initial){const h=active,i=h.cursor++;if(!(i in h.slots))h.slots[i]={current:initial};return h.slots[i];},
 useEffect(fn,deps){const h=active,i=h.cursor++,old=h.slots[i];if(!old||deps.some((v,n)=>!Object.is(old[n],v))){h.slots[i]=deps;h.effects.push(()=>{h.cleanups[i]?.();h.cleanups[i]=fn();});}},
};
function harness(component){const h={slots:[],cleanups:[],cursor:0,effects:[],dirty:false,tree:null,
 render(){for(let n=0;n<30;n++){this.cursor=0;this.effects=[];this.dirty=false;active=this;this.tree=component();for(const fn of this.effects)fn();if(!this.dirty)return this.tree;}throw Error('render loop');},
 unmount(){this.cleanups.forEach(fn=>fn?.());this.cleanups=[];}};h.render();hosts.push(h);return h;}
const noop=()=>null;
function Check(){}function Blank(){}
let notices=[],confirmations=[];
const cache=new Map();
function load(relative){if(cache.has(relative))return cache.get(relative).exports;const filename=path.join(root,relative),mod=new Module(filename,module);mod.filename=filename;mod.paths=Module._nodeModulePaths(root);cache.set(relative,mod);
 mod.require=id=>{
  if(id.endsWith('.module.css'))return{__esModule:true,default:{}};
  if(id==='react')return hooks;if(id==='react/jsx-runtime')return require('react/jsx-runtime');
  // Every red notice the store shows goes through toast.error.
  if(id==='sonner')return{toast:{success:message=>confirmations.push(message),info:noop,error:message=>notices.push(message)},Toaster:noop};
  if(id==='lucide-react')return new Proxy({},{get:()=>noop});
  if(relative.startsWith('components/')&&id==='./provider')return{...load('components/store/provider.tsx'),useStore:()=>providerHost.tree.props.value};
  // The cart page's other parts have their own suites; only its load retry is used here.
  if(relative.startsWith('components/')){
   if(id==='./affiliate-program')return{AffiliateProgram:noop};if(id==='./preorder-notice')return{PreorderNotice:noop};
   if(id==='./checkout-contact')return{CheckoutContact:noop,CheckoutColumn:noop};if(id==='./text-offer')return{TextOffer:noop};
   if(id==='./promo-code')return{PromoCode:noop};if(id==='./product-image')return{ProductImage:noop};if(id==='./catalog')return{ProductCard:noop};
   if(id==='./primitives')return{Field:noop,Check,Blank,Choice:noop,formData:form=>form.fields};
  }
  if(id.startsWith('@/lib/')||id.startsWith('.')){
   const target=id.startsWith('@/')?id.slice(2):path.relative(root,path.resolve(path.dirname(filename),id));
   if(target.endsWith('.json'))return JSON.parse(fs.readFileSync(path.join(root,target),'utf8'));
   assert(target.startsWith('lib/'),'Unapproved module: '+target);return load(target+'.ts');
  }
  throw Error('Unapproved dependency '+id);
 };
 mod._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);return mod.exports;
}
const {products}=load('lib/catalog.ts');
const {applySale}=load('lib/sales.ts');
const {StoreProvider,report}=load('components/store/provider.tsx');
const {Cart}=load('components/store/account.tsx');
const [a,b]=products;assert(a&&b&&a.id!==b.id,'Two catalog products are needed');
const start=T0+3600000,end=start+86400000;
const onSale={...a,price:5000,packPrices:{3:13500},preorder:null,inStock:true,purchasable:true,stockQuantity:100,sale:{enabled:true,percentOff:20,starts:new Date(start).toISOString(),ends:new Date(end).toISOString()}};
const clone=value=>structuredClone(value);
const response=data=>({ok:true,json:async()=>clone(data)});
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return{promise,resolve,reject};};
const flush=async()=>{for(let i=0;i<24;i++)await Promise.resolve();};
const line=product=>({id:product.id,quantity:1});
const totals=cart=>{const total=cart.reduce((sum,l)=>sum+(products.find(p=>p.id===l.id)||a).price*l.quantity,0);return{subtotal:total,discount:0,packDiscount:0,promoDiscount:0,total,items:[],promo:null};};
let listeners,state,auth,reads,calls,cartImpl;
const emit=kind=>[...(listeners.get(kind)||[])].forEach(fn=>fn());
const show=()=>{document.visibilityState='visible';emit('visibilitychange');};
const hide=()=>{document.visibilityState='hidden';emit('visibilitychange');};
const switchAway=()=>{hide();show();};
const gestureCount=()=>['pointerdown','keydown'].reduce((n,kind)=>n+(listeners.get(kind)?.size||0),0);
const context=()=>providerHost.tree.props.value;
const ids=()=>context().store.cart.map(l=>l.id);
const withCart=(cart,changes={})=>({...state,cart,totals:totals(cart),...changes});
// Every state read waits until the case answers it, so the order reads finish in is exact.
const deliver=(n,data=state)=>reads[n].resolve(response(data));
const fail=(n,message=OUTAGE)=>reads[n].reject(Error(message));
const settle=async()=>{await flush();providerHost.render();};
function nodes(tree,out=[]){if(Array.isArray(tree)){tree.forEach(x=>nodes(x,out));return out;}if(tree&&typeof tree==='object'&&tree.props){out.push(tree);nodes(tree.props.children,out);}return out;}
function text(tree){if(tree==null||typeof tree==='boolean')return'';if(Array.isArray(tree))return tree.map(text).join(' ').replace(/\s+/g,' ').trim();if(typeof tree!=='object')return String(tree);return text(tree.props?.children);}
const button=(host,label)=>{const node=nodes(host.tree).find(n=>n.type==='button'&&text(n)===label);assert(node,'Expected button: '+label);return node;};
function unmountAll(){hosts.forEach(h=>h.unmount());hosts=[];}
function mount(options={}){
 unmountAll();now=T0;timers.clear();notices=[];confirmations=[];calls=[];reads=[];cartImpl=null;auth=deferred();listeners=new Map();
 global.document={visibilityState:options.hidden?'hidden':'visible',referrer:'',body:{},querySelector:()=>null,
  addEventListener:(kind,fn)=>{if(!listeners.has(kind))listeners.set(kind,new Set());listeners.get(kind).add(fn);},removeEventListener:(kind,fn)=>listeners.get(kind)?.delete(fn)};
 Object.defineProperty(document,'cookie',{get(){throw Error('Cookies forbidden');},set(){throw Error('Cookies forbidden');}});
 global.window={location:{origin:'https://store.invalid',pathname:'/terms-of-sale',search:''},requestAnimationFrame:()=>0,cancelAnimationFrame(){}};
 for(const key of ['localStorage','sessionStorage'])Object.defineProperty(window,key,{get(){throw Error('Storage forbidden');}});
 Object.defineProperty(global,'navigator',{value:{globalPrivacyControl:false,doNotTrack:null,webdriver:false},configurable:true});
 global.location={assign(){throw Error('Navigation forbidden');}};
 global.MutationObserver=class{observe(){}disconnect(){}};
 const catalog=options.catalog||products,cart=options.cart||[];
 state={products:catalog,cart,cartConflict:null,cartError:'',wishlist:[],savedPacks:[],campaigns:[],customer:{id:'isolated-owner',name:'Fixture',email:'fixture@example.invalid'},authReady:true,googleReady:false,admin:false,payment:{enabled:true,state:'live'},config:{freeShippingAt:20000},totals:totals(cart)};
 global.fetch=(url,request={})=>{
  assert(typeof url==='string'&&url.startsWith('/api/store/'),'Live/unapproved fetch blocked: '+url);
  const action=url.slice('/api/store/'.length),body=request.body?JSON.parse(request.body):undefined;calls.push({action,body});
  if(action==='auth-refresh')return auth.promise;
  if(action==='state'){const gate=deferred();reads.push(gate);return gate.promise;}
  if(action==='cart'){assert(cartImpl,'Unexpected cart write');return cartImpl(body);}
  if(action==='wishlist')return Promise.resolve(response({}));
  throw Error('Unapproved action '+action);
 };
 providerHost=harness(()=>StoreProvider({children:null,initialCatalog:catalog,shoppingMeasurementEnabled:false}));
}
async function started(options){mount(options);auth.resolve(response({}));await flush();assert.equal(reads.length,1,'The page starts one read');}
async function loaded(options){await started(options);deliver(0);await settle();assert.equal(context().ready,true);assert.deepEqual(notices,[]);}
async function firstReadFailed(){await started();fail(0,'Refused');await settle();assert.equal(context().ready,false);assert.deepEqual(notices,[],'A failed first read stays quiet');assert.equal(gestureCount(),2);}
const quietAndLoaded=(cart,message)=>{assert.deepEqual(notices,[],message||'No notice is laid over the page');assert.equal(context().ready,true);assert.equal(context().loadError,'');assert.deepEqual(ids(),cart);};
const failed=[];
async function check(name,run){try{await run();}catch(error){failed.push(name);console.error('FAIL: '+name+'\n  '+String(error&&error.message||error).split('\n').slice(0,6).join('\n  '));}}
(async()=>{
 // 1. Reloads nobody asked for stay quiet when a newer reload or cart change overtook them.
 for(const overtakenFirst of [true,false]){
  await check('a tab opened in the background and brought forward while the page is starting ('+(overtakenFirst?'older read answers first':'newer read answers first')+')',async()=>{
   mount({hidden:true});await flush();assert.equal(reads.length,0,'The first read waits for the sign-in refresh');
   show();await flush();assert.equal(reads.length,1,'Bringing the tab forward starts a read');
   auth.resolve(response({}));await flush();assert.equal(reads.length,2,"The page's own first read starts next and is the newer one");
   const older=withCart([line(a)]),newer=withCart([line(b)]);
   if(overtakenFirst){deliver(0,older);await flush();deliver(1,newer);}else{deliver(1,newer);await flush();deliver(0,older);}
   await settle();quietAndLoaded([b.id],'Opening a page in a background tab shows no error');
   assert.equal(gestureCount(),0,'A first read that succeeded arms no retry');
  });
 }
 await check('the first read already running when the tab is brought forward',async()=>{
  mount({hidden:true});auth.resolve(response({}));await flush();assert.equal(reads.length,1);
  show();await flush();assert.equal(reads.length,2);
  deliver(0,withCart([line(a)]));await flush();deliver(1,withCart([line(b)]));await settle();quietAndLoaded([b.id]);
  // The overtaken first read armed its one retry; the visitor's first press finds the cart loaded.
  assert.equal(gestureCount(),2);emit('pointerdown');await settle();assert.equal(gestureCount(),0);assert.equal(reads.length,2);assert.deepEqual(notices,[]);
 });
 await check('quick tab switches or a window resize: the older of two reloads',async()=>{
  await loaded({cart:[line(a)]});switchAway();switchAway();await flush();assert.equal(reads.length,3);
  deliver(1,withCart([line(a)]));await flush();deliver(2,withCart([line(b)]));await settle();quietAndLoaded([b.id]);
 });
 await check('a sale starting while the tab is brought forward',async()=>{
  mount({catalog:[applySale(onSale,T0)]});auth.resolve(response({}));await flush();deliver(0);await settle();assert.equal(context().ready,true);
  assert.equal(timers.size,1,'One timer waits for the sale to start');
  advance(start+100);await flush();assert.equal(reads.length,2,'The sale start reloads the cart');
  assert(context().store.products,'The provider is still mounted');providerHost.render();assert(context().store.products[0].activeSale,'The sale price shows at once, before any read returns');
  state.products=[applySale(onSale,now)];show();await flush();assert.equal(reads.length,3);
  deliver(1);await flush();deliver(2);await settle();
  assert.deepEqual(notices,[]);assert.equal(context().loadError,'');assert.equal(context().store.pricingStale,false);assert(context().store.products[0].activeSale);
 });
 await check("a tab reload overtaken by the visitor's own cart change",async()=>{
  await loaded();const before=clone(state);show();await flush();assert.equal(reads.length,2);
  cartImpl=async body=>{state.cart=body.cart;state.totals=totals(body.cart);return response({cart:body.cart,totals:state.totals});};
  const adding=context().add(a);await flush();assert.equal(reads.length,3,'The cart change reads the saved cart back');
  deliver(1,before);await flush();deliver(2);await adding;await settle();
  quietAndLoaded([a.id],'The read begun before the cart change is dropped without a notice');
  assert.equal(context().cartSync,'current');assert.equal(confirmations.length,1,'The visitor is told the item was added');
 });
 await check('the one retry after a failed first read, overtaken by a tab switch',async()=>{
  await firstReadFailed();emit('pointerdown');await flush();assert.equal(reads.length,2);assert.equal(gestureCount(),0);
  switchAway();await flush();assert.equal(reads.length,3);
  deliver(1);await flush();deliver(2);await settle();quietAndLoaded([]);
 });
 await check('the first press after a failed first read is the cart page\'s own Retry button',async()=>{
  await firstReadFailed();const view=harness(Cart);assert(text(view.tree).includes(LOAD_ERROR),'The cart page states the failed load');
  emit('pointerdown');const click=button(view,'Retry cart').props.onClick();await flush();assert.equal(reads.length,3,'The press and the click each start a read');
  deliver(1);await flush();deliver(2);await click;await settle();view.render();
  quietAndLoaded([],'The retry the visitor asked for loaded the cart; nothing says it is unavailable');
  assert(!text(view.tree).includes(LOAD_ERROR));
 });
 await check('an overtaken reload that also failed, while the newer one succeeds',async()=>{
  await loaded({cart:[line(a)]});switchAway();switchAway();await flush();
  fail(1,'Stale failure');await flush();deliver(2);await settle();quietAndLoaded([a.id]);
 });
 // 2. A reload that really failed still tells the visitor.
 await check('a tab reload that really fails',async()=>{
  await loaded({cart:[line(a)]});switchAway();await flush();fail(1);await settle();
  assert.deepEqual(notices,[OUTAGE]);assert.equal(context().loadError,LOAD_ERROR);assert.deepEqual(ids(),[a.id],'The last loaded cart stays in view');
 });
 await check('a sale-start reload that really fails',async()=>{
  mount({catalog:[applySale(onSale,T0)]});auth.resolve(response({}));await flush();deliver(0);await settle();
  advance(start+100);await flush();fail(1);await settle();
  assert.deepEqual(notices,[OUTAGE]);assert.equal(context().loadError,LOAD_ERROR);assert(context().store.products[0].activeSale,'The sale still starts on the page');
 });
 await check('an overtaken reload followed by a newer one that really fails: one notice, the real failure',async()=>{
  await loaded({cart:[line(a)]});switchAway();switchAway();await flush();
  deliver(1);await flush();fail(2);await settle();
  assert.deepEqual(notices,[OUTAGE]);assert.equal(context().loadError,LOAD_ERROR);
 });
 await check('the one retry after a failed first read really fails',async()=>{
  await firstReadFailed();emit('keydown');await flush();fail(1,'Refused again');await settle();
  assert.deepEqual(notices,[FIRST_ACTION]);assert.equal(context().loadError,LOAD_ERROR);assert.equal(context().ready,false);
 });
 await check('that retry overtaken by a newer reload that really fails: one notice, the real failure',async()=>{
  await firstReadFailed();emit('pointerdown');await flush();switchAway();await flush();assert.equal(reads.length,3);
  deliver(1);await flush();fail(2);await settle();
  assert.deepEqual(notices,[OUTAGE]);assert.equal(context().loadError,LOAD_ERROR);
 });
 // 3. A visitor's own action that was overtaken still tells them.
 await check('the cart page\'s Retry button, overtaken by a tab switch',async()=>{
  await firstReadFailed();emit('pointerdown');await flush();fail(1,'Refused again');await settle();assert.deepEqual(notices,[FIRST_ACTION]);notices.length=0;
  const view=harness(Cart);const click=button(view,'Retry cart').props.onClick();await flush();assert.equal(reads.length,3);
  switchAway();await flush();assert.equal(reads.length,4);
  deliver(2);await click;await flush();assert.deepEqual(notices,[OVERTAKEN],"The visitor's own retry still says it was overtaken");
  deliver(3);await settle();assert.equal(context().ready,true);assert.deepEqual(notices,[OVERTAKEN]);
 });
 await check('saving to the wishlist, overtaken by a tab switch',async()=>{
  await loaded();const saving=context().wish(a.id).catch(report);await flush();assert.equal(reads.length,2,'The wishlist change reads the account back');
  switchAway();await flush();assert.equal(reads.length,3);
  deliver(1);await saving;assert.deepEqual(notices,[OVERTAKEN]);assert.equal(confirmations.length,0);
  deliver(2,{...state,wishlist:[a.id]});await settle();assert.deepEqual(context().store.wishlist,[a.id]);assert.deepEqual(notices,[OVERTAKEN]);
 });
 await check('a direct retry read, overtaken by a newer read',async()=>{
  await loaded();const retry=context().refresh(),rejected=assert.rejects(retry,{message:OVERTAKEN});await flush();
  switchAway();await flush();deliver(1);await rejected;deliver(2);await settle();quietAndLoaded([]);
 });
 await check('a cart change overtaken by an account change',async()=>{
  await loaded();const gate=deferred();cartImpl=()=>gate.promise;
  const adding=context().add(a).catch(report);await flush();show();await flush();assert.equal(reads.length,2);
  deliver(1,{...state,customer:{id:'another-owner',name:'Other',email:'other@example.invalid'}});await flush();
  gate.resolve(response({cart:[line(a)],totals:totals([line(a)])}));await adding;await settle();
  assert.deepEqual(notices,[ACCOUNT_CHANGED]);assert.deepEqual(ids(),[]);assert.equal(confirmations.length,0);
 });
 unmountAll();
 assert.equal(timers.size,0,'Every timer is cleaned up');assert([...listeners.values()].every(set=>set.size===0),'Every listener is cleaned up');
 assert(!calls.some(call=>['delivery','checkout','pay'].includes(call.action)),'No quote, order or payment call');
 if(failed.length){console.error('\n'+failed.length+' case(s) failed.');process.exitCode=1;return;}
 console.log('PASS: actual StoreProvider keeps overtaken background reloads quiet (tab brought forward, sale start, first-action retry), still reports real failed loads once, and still reports a visitor\'s own overtaken action. Isolated fixtures; no network.');
})().catch(error=>{console.error(error);process.exitCode=1;});
