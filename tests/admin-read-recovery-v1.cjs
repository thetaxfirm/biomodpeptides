/* Actual Admin component, isolated hooks and provider fixtures only.
 * Before the fix at d6d3999, an initial GET admin rejection left the page at
 * "Loading store administration…", with no alert/retry and no reread after
 * transport recovery plus same-admin rerenders. A fresh mount succeeded.
 * No network, credentials, real people, order/payment or inventory calls. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const root=process.env.BIOMOD_ADMIN_TEST_ROOT||path.resolve(__dirname,'..');
const projectRequire=Module.createRequire(path.join(root,'package.json'));
const ts=projectRequire('typescript'),React=projectRequire('react');
let active;
const hooks={...React,
 useState(initial){const h=active,i=h.cursor++;if(!(i in h.slots))h.slots[i]=typeof initial==='function'?initial():initial;return[h.slots[i],value=>{const next=typeof value==='function'?value(h.slots[i]):value;if(!Object.is(next,h.slots[i])){h.slots[i]=next;h.dirty=true;h.writes++;}}];},
 useRef(initial){const h=active,i=h.cursor++;if(!(i in h.slots))h.slots[i]={current:initial};return h.slots[i];},
 useEffect(fn,deps){const h=active,i=h.cursor++,old=h.slots[i];if(!old||deps.some((v,n)=>!Object.is(old[n],v))){h.slots[i]=deps;h.effectFns[i]=fn;h.effects.push(()=>{h.cleanups[i]?.();h.cleanups[i]=fn();});}},
};
let hosts=[];
function mount(props={},Component=Admin){const h={props,slots:[],effectFns:[],cleanups:[],cursor:0,effects:[],dirty:false,writes:0,tree:null,beforeEffects:null,
 render(){for(let n=0;n<30;n++){this.cursor=0;this.effects=[];this.dirty=false;active=this;this.tree=Component(this.props);if(n===0)this.beforeEffects=this.tree;for(const fn of this.effects)fn();if(!this.dirty)return this.tree;}throw Error('render loop');},
 replay(){this.cleanups.forEach(fn=>fn?.());this.effectFns.forEach((fn,i)=>{if(fn)this.cleanups[i]=fn();});this.render();},
 unmount(){this.cleanups.forEach(fn=>fn?.());this.cleanups=[];},};h.render();hosts.push(h);return h;}
function nodes(t,out=[]){if(Array.isArray(t))t.forEach(x=>nodes(x,out));else if(t&&typeof t==='object'&&t.props){out.push(t);nodes(t.props.children,out);}return out;}
function text(t){if(t==null||typeof t==='boolean')return'';if(Array.isArray(t))return t.map(text).join(' ').replace(/\s+/g,' ').trim();if(typeof t!=='object')return String(t);if(t.type===AdminProducts)return (t.props.edited?[t.props.edited]:t.props.products).map(p=>p.name).join(' ');return text(t.props?.children);}
const find=(h,p)=>{const n=nodes(h.tree).find(p);assert(n,'Expected rendered control');return n;};
const button=(h,label)=>find(h,n=>n.type==='button'&&text(n)===label);
const alerts=h=>nodes(h.tree).filter(n=>n.props.role==='alert').map(text).join(' ');
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};};
const flush=async h=>{for(let i=0;i<16;i++)await Promise.resolve();h?.render();};
const noop=()=>null;
function AdminOverview(){}function AdminPresales(){}function PresaleProductPicker(){}function Field(){}function Check(){}function Choice(){}function Blank(){}function AuthPage(){}function ShippingLabel(){}function OrdersAdmin(){}function Dialog(){}function Tabs(){}function TabsTrigger(){}function TabsContent(){}function CoaAutomation(){}function ChangeHistory(){}function AdminProducts(){}function AdminShippingSettings(){}function AdminOrderAlerts(){}function RestaurantPartners(){}
const ownerA={id:'fixture-admin-a',name:'Fixture A',email:'a@example.invalid'};
const ownerB={id:'fixture-admin-b',name:'Fixture B',email:'b@example.invalid'};
const fixture=(label='Snapshot A')=>({settingsVersion:'fixture-version',config:{presalesEnabled:false,rewardsEnabled:false,affiliateEnabled:false,packDiscounts:{},shippingCents:null,freeShippingAt:20000},products:[{id:900001,name:label,price:10000,stockQuantity:1,inStock:true,purchasable:true}],campaigns:[{id:'fixture-campaign',title:'Simulated campaign',active:false,starts:'2099-01-01',ends:'2099-02-01'}],orders:[{id:'fixture-order',status:'pending',total:10000,created:0,data:{items:[]}}],requests:[{id:'fixture-request',kind:'fixture',status:'new',created:0,data:{}}],searchPublishing:{}});
let state,apiImpl,refreshImpl,calls,reports,successes,infos,refreshCalls,allowedMutation;
const provider={useStore:()=>({...state,refresh:()=>{refreshCalls++;return refreshImpl();}}),api:async(action,body)=>{if(action.startsWith('admin?section='))action='admin';assert(action==='admin'||action===allowedMutation,'Only GET admin and explicitly permitted simulated action are allowed');if(action==='admin')assert.equal(body,undefined,'Read retry never has a mutation payload');calls.push({action,body});return apiImpl(action,body);},report:e=>reports.push(e)};
const issuesLib=(()=>{const f=path.join(root,'lib/request-issues.ts'),m=new Module(f,module);m.filename=f;m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,f);return m.exports;})();
const inboxFilename=path.join(root,'components/store/request-inbox.tsx'),inboxModule=new Module(inboxFilename,module);
inboxModule.filename=inboxFilename;inboxModule.paths=Module._nodeModulePaths(root);
inboxModule.require=id=>id==='@/lib/reply-composer'?(()=>{const f=path.join(root,'lib/reply-composer.ts'),m=new Module(f,module);m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,f);return m.exports;})():id==='@/lib/owner-referral'?(()=>{const m={exports:{}};new Function('exports',require('typescript').transpileModule(require('node:fs').readFileSync(require('node:path').join(__dirname,'..','lib/owner-referral.ts'),'utf8'),{compilerOptions:{module:1,target:9}}).outputText)(m.exports);return m.exports;})():id==='@/lib/customer-context'?(()=>{const m={exports:{}};new Function('exports',require('typescript').transpileModule(require('node:fs').readFileSync(require('node:path').join(__dirname,'..','lib/customer-context.ts'),'utf8'),{compilerOptions:{module:1,target:9}}).outputText)(m.exports);return m.exports;})():id==='@/lib/request-issues'?issuesLib:id==='./request-work-editor'?{RequestWorkEditor:()=>null}:id==='./customer-orders'?{CustomerOrders:()=>null}:id==='react'?hooks:id==='react/jsx-runtime'?projectRequire(id):id.endsWith('.module.css')?{__esModule:true,default:new Proxy({},{get:(_,key)=>String(key)})}:(()=>{throw Error('Unexpected inbox dependency '+id);})();
inboxModule._compile(ts.transpileModule(fs.readFileSync(inboxFilename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,inboxFilename);
const {RequestInbox}=inboxModule.exports;
const filename=path.join(root,'components/store/admin.tsx');
const mod=new Module(filename,module);mod.filename=filename;mod.paths=Module._nodeModulePaths(root);
mod.require=id=>{
 if(id==='./admin-rewards')return{AdminRewards:()=>null};if(id==='./affiliate-program')return {AffiliateProgram:()=>null}; /* Affiliate behavior has separate tests. */
 if(id==='@/lib/fulfillment'){const m={exports:{}};new Function('exports',require('typescript').transpileModule(require('node:fs').readFileSync(require('node:path').join(root,'lib/fulfillment.ts'),'utf8'),{compilerOptions:{module:1,target:9}}).outputText)(m.exports);return m.exports;}
 if(id==='./fulfillment-admin')return {FulfillmentQueue:()=>null,CarrierConnection:()=>null};
 if(id==='@/lib/admin-navigation'){const f=path.join(root,'lib/admin-navigation.ts'),m=new Module(f,module);m.filename=f;m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,f);return m.exports;}
 if(id==='react')return hooks;if(id==='react/jsx-runtime')return projectRequire('react/jsx-runtime');if(id==='./provider')return provider;
 if(id==='sonner')return{toast:{success:v=>successes.push(v),info:v=>infos.push(v)}};
 if(id==='@/lib/catalog')return{money:c=>'$'+(c/100).toFixed(2)};if(id==='@/lib/packs')return{supportsPacks:p=>Boolean(p.categories?.some(c=>['research-compounds','spray-products','softgels'].includes(c.slug)))};
 if(id==='./account')return{AuthPage};if(id==='./shipping-admin')return{ShippingLabel};if(id==='./orders-admin')return{OrdersAdmin};
 if(id==='./coa-automation')return{CoaAutomation};
 if(id==='./admin-overview')return{AdminOverview};if(id==='./presale-product-picker')return{PresaleProductPicker};
 if(id==='./change-history')return{ChangeHistory};
 if(id==='./admin-presales')return{AdminPresales};
 if(id==='./admin-products')return{AdminProducts};
 if(id==='./admin-shipping-settings'){
  const file=path.join(root,'components/store/admin-shipping-settings.tsx'),child=new Module(file,module);child.filename=file;child.paths=Module._nodeModulePaths(root);
  child.require=dep=>dep==='@/lib/shipping-options'?{}:dep.endsWith('.module.css')?{}:mod.require(dep);
  child._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);
  return{AdminShippingSettings};
 }

 if(id==='./admin-order-alerts')return{AdminOrderAlerts};
 if(id==='./restaurant-partners-admin')return{RestaurantPartners};
 // The real device-preference module: with no browser here it must be inert, not throw.
 if(id==='@/lib/admin-theme'){const f=path.join(root,'lib/admin-theme.ts'),m=new Module(f,module);m.filename=f;m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,f);return m.exports;}
 // The nav's class names come from its stylesheet; the harness keeps the key as the name.
 if(id.endsWith('.module.css'))return{__esModule:true,default:new Proxy({},{get:(_,key)=>String(key)})};
 if(id==='./team-admin')return{TeamAdmin:noop};if(id==='./site-updates')return{SiteUpdates:noop};if(id==='@/lib/staff')return require('./staff-module-fixture.cjs').loadStaffModule();
 if(id==='./request-inbox')return{RequestInbox};
 if(id==='./primitives')return{Field,Check,Choice,Blank,formData:form=>form.fields};
 if(id==='@/components/ui/tabs')return{Tabs,TabsTrigger,TabsList:noop,TabsContent};
 if(id==='@/components/ui/dialog')return{Dialog,DialogContent:noop,DialogTitle:noop,DialogDescription:noop};
 if(['./contacts-admin','./traffic-diagnostics','./promo-analytics','./seo-admin','./sales-diagnostics','./order-admin','@/components/ui/tabs','@/components/ui/table'].includes(id))return new Proxy({}, {get:()=>noop});
 throw Error('Unexpected dependency '+id);
};
mod._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);
const {Admin}=mod.exports;
global.fetch=()=>{throw Error('Network forbidden in isolated test');};
function reset(overrides={}){hosts.forEach(h=>h.unmount());hosts=[];state={store:{admin:true,customer:ownerA,payment:{state:'live'}},ready:true,loadError:'',...overrides};calls=[];reports=[];successes=[];infos=[];refreshCalls=0;allowedMutation=null;apiImpl=async()=>fixture();refreshImpl=async()=>{};}
const reads=()=>calls.filter(c=>c.action==='admin').length;
const mutations=()=>calls.filter(c=>c.action!=='admin').length;
const settingsForm=h=>nodes(h.tree).find(n=>n.type==='form');
const event=()=>({preventDefault(){},currentTarget:{fields:{pack3:'',pack5:'',pack10:'',shipping:'',threshold:'200'}}});
const shippingDone=h=>find(h,n=>n.type===OrdersAdmin).props.reload;
const queue=h=>find(h,n=>n.type===OrdersAdmin).props;
const productPanel=h=>find(h,n=>n.type===AdminProducts);
const editFirst=h=>{const panel=productPanel(h);panel.props.onEdit(panel.props.products[0]);};
const productNames=h=>String(Boolean(productPanel(h).props.edited));
(async()=>{
 // Default and deep-linked sections use the actual Admin and Experience components.
 // Administration opens on Today; daily work follows in order, reports sit at the end.
 reset();let h=mount();await flush(h);
 assert.equal(find(h,n=>n.type===Tabs).props.value,'overview');
 assert.deepEqual(nodes(h.tree).filter(n=>n.type===TabsTrigger).slice(0,3).map(n=>[n.props.value,text(n)]),[['overview','Today'],['orders','Orders'],['requests','Requests']]);
 // Sections holding several pages open a dropdown: the section is a plain button that opens the
 // page it is showing, and each page inside it is a real destination of its own.
 const pages=nodes(h.tree).filter(n=>n.type===TabsTrigger).map(n=>n.props.value);
 for(const page of ['diagnostics','traffic','search','changes'])assert(pages.includes(page),page+' is reachable from the Reports section');
 const labels=h=>nodes(h.tree).filter(n=>n.props?.className==='sectionLabel').map(text);
 // This fixture carries no role, so it falls back to manager: Restaurants is the owner's page, so
 // Affiliates holds one page here and stays a plain destination rather than a dropdown.
 assert.deepEqual(labels(h),['Products','Customers','Settings','Reports'],'a section with one page needs no dropdown');
 assert(pages.includes('affiliates')&&!pages.includes('restaurants'));
 // Restaurants is its own page beside the affiliate program, not a fold inside it.
 const affiliatePage=fs.readFileSync(path.join(__dirname,'..','components/store/affiliate-program.tsx'),'utf8');
 assert(!/RestaurantPartners/.test(affiliatePage),'the affiliate page no longer embeds it');
 // Every page belongs to exactly one section, so none can be stranded with no way to reach it.
 const admin=fs.readFileSync(path.join(__dirname,'..','components/store/admin.tsx'),'utf8')+fs.readFileSync(path.join(root,'lib/admin-navigation.ts'),'utf8');
 const declaredBlock=/const adminTabs = \[([\s\S]*?)\] as const;/.exec(admin);
 assert(declaredBlock,'the page list is still a literal');
 const declared=[...declaredBlock[1].matchAll(/\['([a-z]+)',/g)].map(m=>m[1]);
 const listed=[...admin.matchAll(/tabs: \[([^\]]*)\]/g)].flatMap(m=>m[1].match(/'[^']+'/g)||[]).map(v=>v.slice(1,-1));
 assert(declared.length>=15,'the page list was read, not missed by the pattern');
 assert.deepEqual([...declared].sort(),[...listed].sort(),'every page sits in exactly one section');
 assert.equal(new Set(listed).size,listed.length,'and in only one');
 // The sections run down the left-hand side, with the page beside them (owner, Nov 13 2026).
 const css=fs.readFileSync(path.join(__dirname,'..','components/store/admin-nav.module.css'),'utf8');
 assert.match(css,/\.shell \{[^}]*flex-direction: row;/,'the section list sits to the left of the page');
 assert.match(css,/\.sectionMenu \{[^}]*left: calc\(100% \+ 9px\)/,'and a dropdown opens to its right, into the page');
 assert.match(css,/\.tabs \{[^}]*position: sticky/,'and stays put while the page scrolls');
 assert.match(css,/\.section:hover > \.sectionMenu, \.section:focus-within > \.sectionMenu \{[^}]*visibility: visible/,'a section opens on hover and on keyboard focus');
 assert.match(css,/@media \(max-width: 900px\) \{[\s\S]*?\.sectionMenu \{ position: static; display: contents/,'and every page is listed outright where there is no hover');
 assert(nodes(h.tree).some(n=>n.type===AdminOverview),'Today is shown on open');
 const openWork=find(h,n=>n.type===AdminOverview).props.onOpen;
 openWork('orders','unpaid');h.render();assert.equal(find(h,n=>n.type===Tabs).props.value,'orders');
 assert.equal(queue(h).viewRequest.tab,'unpaid','Today opens the matching order work queue');
 const firstViewRevision=queue(h).viewRequest.revision;
 openWork('orders','unpaid');h.render();assert(queue(h).viewRequest.revision>firstViewRevision,'reopening a work card reselects its queue after manual navigation');
 for(const initialTab of ['orders','promos','settings','changes','unknown','https://example.invalid/','../orders']){
  reset({store:{admin:false,customer:null}});h=mount({initialTab});
  assert.equal(h.tree.type,AuthPage);assert.equal(h.tree.props.returnTo,'/admin?tab='+(['orders','promos','settings','changes'].includes(initialTab)?initialTab:'overview'));assert.equal(reads(),0);
 }
 const experienceFile=path.join(root,'components/store/experience.tsx');
 const experienceModule=new Module(experienceFile,module);experienceModule.filename=experienceFile;experienceModule.paths=Module._nodeModulePaths(root);
 experienceModule.require=id=>id==='react/jsx-runtime'?projectRequire(id):id==='./admin'?{Admin}:id==='./account'?new Proxy({}, {get:(_,name)=>name==='AuthPage'?AuthPage:noop}):new Proxy({}, {get:()=>noop});
 experienceModule._compile(ts.transpileModule(fs.readFileSync(experienceFile,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,experienceFile);
 const routed=experienceModule.exports.Experience({path:'admin',query:{tab:'promos'}});assert.equal(routed.type,Admin);assert.equal(routed.props.initialTab,'promos');
 reset();h=mount(routed.props);await flush(h);assert.equal(find(h,n=>n.type===Tabs).props.value,'promos');
 h.props={initialTab:'orders'};h.render();assert.equal(find(h,n=>n.type===Tabs).props.value,'orders');

 // Notification links retain the exact request through sign-in/reset routes and
 // force Requests only for a valid identifier. Invalid query text cannot alter returnTo.
 const linkedId='abcdef01-0000-4000-8000-000000000001',nextLinkedId='abcdef02-0000-4000-8000-000000000002';
 const linkedRoute=experienceModule.exports.Experience({path:'admin',query:{tab:'orders',request:linkedId.toUpperCase()}});
 assert.equal(linkedRoute.type,Admin);assert.equal(linkedRoute.props.initialRequest,linkedId.toUpperCase());
 reset({store:{admin:false,customer:null}});h=mount(linkedRoute.props);
 assert.equal(h.tree.type,AuthPage);assert.equal(h.tree.props.returnTo,'/admin?tab=requests&request='+linkedId);assert.equal(reads(),0);
 const exactReturn=h.tree.props.returnTo;
 for(const path of ['admin/login','login','forgot-password','reset-password']) {
  const routedAuth=experienceModule.exports.Experience({path,query:{returnTo:exactReturn}});
  assert.equal(routedAuth.type,AuthPage);assert.equal(routedAuth.props.returnTo,exactReturn,'Authentication routing preserves the exact request destination');
 }
 for(const initialRequest of ['not-a-request',linkedId+'&tab=team','../requests',linkedId+'|email','https://example.invalid/']) {
  reset({store:{admin:false,customer:null}});h=mount({initialTab:'orders',initialRequest});
  assert.equal(h.tree.props.returnTo,'/admin?tab=orders');assert.equal(reads(),0);
 }
 reset();h=mount(linkedRoute.props);await flush(h);
 assert.equal(find(h,n=>n.type===Tabs).props.value,'requests');
 assert.equal(find(h,n=>n.type===RequestInbox).props.focusId,linkedId);assert.equal(find(h,n=>n.type===RequestInbox).props.activeTab,true);
 h.props={initialTab:'orders',initialRequest:nextLinkedId};h.render();
 assert.equal(find(h,n=>n.type===RequestInbox).props.focusId,nextLinkedId,'A new notification link selects its own request');
 const navigation=[];global.window={location:{href:'https://example.invalid/admin?tab=requests&request='+nextLinkedId+'&measurement=off#desk'},history:{replaceState:(_state,_title,url)=>{navigation.push(url);global.window.location.href=new URL(url,'https://example.invalid').href;}}};
 find(h,n=>n.type===Tabs).props.onValueChange('orders');h.render();
 assert.equal(navigation.at(-1),'/admin?tab=orders&measurement=off#desk');assert.equal(find(h,n=>n.type===RequestInbox).props.focusId,null);assert.equal(find(h,n=>n.type===RequestInbox).props.activeTab,false);
 find(h,n=>n.type===Tabs).props.onValueChange('requests');h.render();
 assert.equal(navigation.at(-1),'/admin?tab=requests&measurement=off#desk');assert.equal(find(h,n=>n.type===RequestInbox).props.focusId,null,'Returning to Requests must not reopen a previously consumed email link');
 find(h,n=>n.type===Tabs).props.onValueChange('orders');h.render();const refreshedUrl=new URL(global.window.location.href);delete global.window;
 reset();h=mount(experienceModule.exports.Experience({path:'admin',query:Object.fromEntries(refreshedUrl.searchParams)}).props);await flush(h);
 assert.equal(find(h,n=>n.type===Tabs).props.value,'orders','Refreshing after leaving an email link stays on the selected tab');

 // A lightweight inbox read asks for new requests even with no known IDs, includes
 // the exact linked request and every delivery/activity map, and never resets parent forms.
 reset();h=mount({initialTab:'requests',initialRequest:linkedId});await flush(h);
 const reader=find(h,n=>n.type===RequestInbox).props.onRefreshReplies;
 const deskResult={requests:[{id:linkedId,kind:'contact',status:'new',created:0,data:{subject:'Synthetic linked request'}}],replies:{[linkedId]:{status:'ready',revision:2}},forwards:{[linkedId]:[]},activity:{[linkedId]:[{at:0,text:'Synthetic activity'}]},issues:{[linkedId]:{issue:'other'}},external:{[linkedId]:[]}};
 allowedMutation='admin-request-replies';apiImpl=async action=>{assert.equal(action,'admin-request-replies');return deskResult;};
 const parentKey=settingsForm(h).key,parentToken=queue(h).reloadToken;
 settingsForm(h).props.onChangeCapture();h.render();const parentWrites=h.writes;
 assert.deepEqual(await reader([],linkedId),deskResult);
 assert.deepEqual(calls.at(-1),{action:'admin-request-replies',body:{ids:[],refreshRequests:false,focusId:linkedId}});
 const knownIds=Array.from({length:205},(_,i)=>'synthetic-request-'+i);
 assert.deepEqual(await reader(knownIds,nextLinkedId),deskResult);
 assert.deepEqual(calls.at(-1).body,{ids:knownIds.slice(0,200),refreshRequests:false,focusId:nextLinkedId});
 h.render();assert.equal(h.writes,parentWrites);assert.equal(settingsForm(h).key,parentKey);assert.equal(queue(h).reloadToken,parentToken);assert(button(h,'Refresh administration').props.disabled,'Snapshot reads retain unsaved parent settings');
 assert.equal(reads(),1);assert.deepEqual(calls.map(c=>c.action),['admin','admin-request-replies','admin-request-replies'],'These callbacks only read; they never prepare, send, forward or mark a request');
 assert.equal(find(h,n=>n.type===RequestInbox).props.onRefreshReplies,reader,'The reader stays stable across parent rerenders');
 const changesRoute=experienceModule.exports.Experience({path:'admin',query:{tab:'changes'}});assert.equal(changesRoute.type,Admin);assert.equal(changesRoute.props.initialTab,'changes');
 const permissionModule=require('./staff-module-fixture.cjs').loadStaffModule();
 for(const role of ['owner','manager','support','fulfillment']) {
  reset();apiImpl=async()=>({...fixture(),role,permissions:permissionModule.permissionsFor(role)});h=mount(changesRoute.props);await flush(h);
  const mayRead=role==='owner'||role==='manager';
  assert.equal(find(h,n=>n.type===Tabs).props.value,mayRead?'changes':'orders');
  assert.equal(nodes(h.tree).some(n=>n.type===TabsTrigger&&n.props.value==='changes'),mayRead);
  // Restaurants stays the owner's page, exactly as restrictive as the fold it replaced.
  assert.equal(nodes(h.tree).some(n=>n.type===TabsTrigger&&n.props.value==='restaurants'),role==='owner','only the owner sees Restaurants');
  assert.equal(nodes(h.tree).some(n=>n.props?.className==='sectionLabel'&&text(n).startsWith('Affiliates')),role==='owner','and only then does Affiliates become a dropdown');
  // This route opens the Change log, so exactly the section holding it reads as where you are.
  const marked=nodes(h.tree).filter(n=>typeof n.props?.className==='string'&&n.props.className.includes('sectionOpen'));
  assert.equal(marked.length,mayRead?1:0,'one section at a time is marked open');
  if(mayRead)assert.equal(text(nodes(marked[0]).find(n=>n.props?.className==='sectionLabel')),'Settings · Change log','and it names the page it is on');
  assert.equal(nodes(h.tree).some(n=>n.type===ChangeHistory),mayRead,'History is never mounted without reports permission');
  assert.equal(nodes(h.tree).some(n=>n.type===AdminProducts),mayRead,'Products editor is never mounted without store write permission');
  assert.equal(nodes(h.tree).some(n=>n.type===AdminShippingSettings),mayRead,'Shipping settings are never mounted without store write permission');
  assert.equal(nodes(h.tree).some(n=>n.type===AdminOrderAlerts),mayRead,'The new-order alert list is never mounted without store write permission');
 }
 reset();h=mount({initialTab:'changes'});await flush(h);const priorHistoryKey=find(h,n=>n.type===ChangeHistory).key;
 button(h,'Refresh administration').props.onClick();await flush(h);assert.notEqual(find(h,n=>n.type===ChangeHistory).key,priorHistoryKey,'Global admin refresh remounts the history reader');
 const urls=[];global.window={location:{href:'https://example.invalid/admin?measurement=off'},history:{replaceState:(_state,_title,url)=>urls.push(url)}};
 find(h,n=>n.type===Tabs).props.onValueChange('changes');h.render();assert.equal(urls.at(-1),'/admin?measurement=off&tab=changes');
 find(h,n=>n.type===Tabs).props.onValueChange('orders');h.render();assert.equal(urls.at(-1),'/admin?measurement=off&tab=orders');delete global.window;


 // An open, healthy empty snapshot can read two new orders without a remount or mutation.
 reset();apiImpl=async()=>({...fixture(),orders:[]});h=mount();await flush(h);
 const emptyToken=queue(h).reloadToken;assert.equal(emptyToken,1);
 const initialKey=settingsForm(h).key;
 find(h,n=>n.type===Tabs).props.onValueChange('promos');
 productPanel(h).props.onQuery('Snapshot');h.render();
 const updated={...fixture(),orders:['order001-new','order002-new'].map((id,i)=>({id,status:i?'shipped':'paid',total:10000,created:0,data:{items:[]}}))};
 const newRead=deferred();apiImpl=()=>newRead.promise;h.render();assert.equal(reads(),1,'Same-owner rerender alone must not poll');
 const manualRefresh=button(h,'Refresh administration').props.onClick;manualRefresh();manualRefresh();h.render();
 assert.equal(reads(),2);assert(button(h,'Refreshing administration…').props.disabled);assert.equal(settingsForm(h).key,initialKey);
 newRead.resolve(updated);await flush(h);
 assert.equal(queue(h).reloadToken,emptyToken+1,'A newer snapshot tells the order queue to reload');
 assert.equal(find(h,n=>n.type===Tabs).props.value,'promos');assert.equal(productPanel(h).props.query,'Snapshot');
 assert.notEqual(settingsForm(h).key,initialKey);assert(find(h,n=>n.type==='time').props.dateTime);assert.equal(mutations(),0);assert.equal(refreshCalls,0);
 const acceptedKey=settingsForm(h).key,acceptedTime=find(h,n=>n.type==='time').props.dateTime,acceptedToken=queue(h).reloadToken;
 apiImpl=async()=>{throw Error('Simulated manual read outage');};button(h,'Refresh administration').props.onClick();await flush(h);
 assert.match(alerts(h),/could not refresh/);assert.equal(queue(h).reloadToken,acceptedToken,'A failed read keeps the loaded queue');assert.equal(settingsForm(h).key,acceptedKey);assert.equal(find(h,n=>n.type==='time').props.dateTime,acceptedTime);
 assert.equal(mutations(),0);

 // Input changes, controlled settings flags, editor and all admin forms protect drafts.
 reset();apiImpl=async()=>({...fixture(),orders:updated.orders});h=mount();await flush(h);
 const cleanRefresh=button(h,'Refresh administration').props.onClick;
 for(const formTitle of ['Mix-and-match discounts']){
  const form=nodes(h.tree).find(n=>n.type==='form'&&(formTitle==='Tracking number / carrier'?nodes(n).some(f=>f.type===Field&&f.props.label===formTitle):text(n).includes(formTitle)));assert(form);
  const key=form.key;form.props.onChangeCapture();h.render();const before=reads();cleanRefresh();button(h,'Refresh administration').props.onClick();
  assert.equal(reads(),before);assert(button(h,'Refresh administration').props.disabled);assert(text(h.tree).includes('Save or discard unsaved edits'));
  find(h,n=>n.type===Tabs).props.onValueChange('products');h.render();assert.equal(find(h,n=>n.type===Tabs).props.value,'overview');
  button(h,'Discard unsaved edits').props.onClick();h.render();assert.equal(button(h,'Refresh administration').props.disabled,false);assert.notEqual(settingsForm(h).key,key);
 }
 {const panel=find(h,n=>n.type===AdminPresales);const revision=panel.props.onDraft();h.render();assert(button(h,'Refresh administration').props.disabled);panel.props.onDiscard(revision);h.render();assert(!button(h,'Refresh administration').props.disabled);}
 {const generation=queue(h).formGeneration;queue(h).markDraft('order:order001-new');h.render();const before=reads();cleanRefresh();button(h,'Refresh administration').props.onClick();
  assert.equal(reads(),before);assert(button(h,'Refresh administration').props.disabled);assert(text(h.tree).includes('Save or discard unsaved edits'));
  find(h,n=>n.type===Tabs).props.onValueChange('products');h.render();assert.equal(find(h,n=>n.type===Tabs).props.value,'overview');
  button(h,'Discard unsaved edits').props.onClick();h.render();assert.equal(button(h,'Refresh administration').props.disabled,false);assert.notEqual(queue(h).formGeneration,generation);}
 find(h,n=>n.type===Check).props.onChange(true);h.render();assert.equal(find(h,n=>n.type===Check).props.checked,true);assert(button(h,'Refresh administration').props.disabled);
 button(h,'Discard unsaved edits').props.onClick();h.render();assert.equal(find(h,n=>n.type===Check).props.checked,false);
 editFirst(h);h.render();assert.equal(productNames(h),'true');assert(button(h,'Refresh administration').props.disabled);
 const productForm=productPanel(h);productForm.props.onDraft();h.render();
 productPanel(h).props.onCancel();h.render();assert.equal(productNames(h),'false');assert.equal(button(h,'Refresh administration').props.disabled,false);assert.equal(mutations(),0);

 // Starting clean is insufficient: edits during a pending read preserve both
 // uncontrolled field instances and controlled flags, and do not accept that response.
 reset();h=mount({initialTab:'settings'});await flush(h);const draftKey=settingsForm(h).key,draftTime=find(h,n=>n.type==='time').props.dateTime;
 const delayed=deferred();apiImpl=()=>delayed.promise;button(h,'Refresh administration').props.onClick();h.render();
 settingsForm(h).props.onChangeCapture();find(h,n=>n.type===Check).props.onChange(true);h.render();
 delayed.resolve(fixture('Discarded refresh'));await flush(h);
 assert.equal(settingsForm(h).key,draftKey);assert.equal(find(h,n=>n.type===Check).props.checked,true);assert(!text(h.tree).includes('Discarded refresh'));assert.equal(find(h,n=>n.type==='time').props.dateTime,draftTime);
 assert.match(alerts(h),/Refresh paused to protect unsaved edits/);assert(button(h,'Retry administration').props.disabled);
 const dirtyRetry=button(h,'Retry administration').props.onClick;dirtyRetry();assert.equal(reads(),2);
 const staleSubmit=settingsForm(h).props.onSubmit;
 button(h,'Discard unsaved edits').props.onClick();h.render();apiImpl=async()=>fixture('Accepted fresh snapshot');button(h,'Retry administration').props.onClick();await flush(h);
 assert(text(h.tree).includes('Accepted fresh snapshot'));assert.equal(find(h,n=>n.type===Tabs).props.value,'settings');assert.equal(find(h,n=>n.type===Check).props.checked,false);
 await staleSubmit(event());assert.equal(mutations(),0,'Detached pre-refresh forms cannot submit stale values');

 // Saving one form never clears a different draft; edits during a POST remain
 // unsaved. The successful action itself is never replayed by a later GET retry.
 reset();apiImpl=async()=>({...fixture(),orders:updated.orders});h=mount();await flush(h);allowedMutation='admin-order';
 queue(h).markDraft('order:order001-new');queue(h).markDraft('order:order002-new');h.render();apiImpl=async()=>({message:'Simulated fulfillment saved'});
 await queue(h).submit({preventDefault(){},currentTarget:{fields:{tracking:'fixture tracking',status:'shipped'}}},'order',d=>({...d,id:'order001-new'}),'order:order001-new');h.render();
 assert.equal(mutations(),1);assert.equal(reads(),1);assert(button(h,'Refresh administration').props.disabled);assert.match(alerts(h),/protect unsaved edits/);
 button(h,'Discard unsaved edits').props.onClick();h.render();apiImpl=async()=>updated;button(h,'Retry administration').props.onClick();await flush(h);assert.equal(mutations(),1);assert.equal(reads(),2);
 reset();h=mount();await flush(h);allowedMutation='admin-config';settingsForm(h).props.onChangeCapture();h.render();const saving=deferred();apiImpl=()=>saving.promise;
 const save=settingsForm(h).props.onSubmit(event());h.render();assert(button(h,'Refresh administration').props.disabled);button(h,'Refresh administration').props.onClick();assert.equal(reads(),1);
 settingsForm(h).props.onChangeCapture();find(h,n=>n.type===Check).props.onChange(true);h.render();saving.resolve({message:'Earlier settings saved'});await save;h.render();
 assert(button(h,'Refresh administration').props.disabled);assert.equal(find(h,n=>n.type===Check).props.checked,true);assert.equal(reads(),1);assert.equal(mutations(),1);assert.match(alerts(h),/protect unsaved edits/);

 // Closing and reopening an editor during an earlier save creates a different
 // draft even for the same product. Its version must never reuse the old value.
 reset();h=mount();await flush(h);allowedMutation='admin-product';editFirst(h);h.render();
 const editor=productPanel(h);
 const productSave=deferred();apiImpl=()=>productSave.promise;
 const oldProductSave=editor.props.onSave({preventDefault(){},currentTarget:{fields:{price:'100',stockQuantity:'1',maxQuantity:'100',salePercent:''}}});h.render();
 productPanel(h).props.onCancel();h.render();editFirst(h);h.render();
 assert.equal(calls.find(c=>c.action==='admin-product').body.expectedStock,1,'Product save uses the loaded stock snapshot');
 assert.equal(calls.find(c=>c.action==='admin-product').body.stockQuantity,1);
 productSave.resolve({message:'Earlier product saved'});await oldProductSave;h.render();
 assert.equal(productNames(h),'true');assert(button(h,'Refresh administration').props.disabled);assert.equal(mutations(),1);assert.equal(reads(),1);assert.match(alerts(h),/protect unsaved edits/);

 // Extracted Products editor retains the original stock snapshot, configured offers
 // and cents/pack transforms. A failed inventory save leaves the draft intact.
 reset();const configured={...fixture().products[0],categories:[{slug:'softgels'}],stockQuantity:37,preorder:{enabled:false,percentOff:15,ships:'early November 2026'},packPrices:{3:25000,5:null,10:80000}};
 apiImpl=async()=>({...fixture(),products:[configured]});h=mount({initialTab:'products'});await flush(h);editFirst(h);h.render();
 productPanel(h).props.onEdit({...productPanel(h).props.edited,availability:'sold_out',inStock:false,purchasable:false,sale:{enabled:true,percentOff:20,starts:'2099-01-01T00:00:00Z',ends:'2099-01-04T00:00:00Z'}});h.render();
 allowedMutation='admin-product';apiImpl=async action=>{if(action==='admin-product')throw Error('Synthetic inventory conflict');return fixture();};
 await productPanel(h).props.onSave({preventDefault(){},currentTarget:{fields:{price:'125.50',fixed3:'',fixed5:'500.75',fixed10:'800',stockQuantity:'35',maxQuantity:'12',preorderPercent:'15',preorderShips:'early November 2026',salePercent:'20',saleStarts:'2099-01-01T00:00:00Z',saleEnds:'2099-01-04T00:00:00Z'}}});h.render();
 const productWrite=calls.find(c=>c.action==='admin-product').body;
 assert.equal(productWrite.expectedStock,37);assert.equal(productWrite.stockQuantity,35);assert.equal(productWrite.availability,'sold_out');assert.equal(productWrite.inStock,false);assert.equal(productWrite.purchasable,false);assert.equal(productWrite.price,12550);assert.equal(productWrite.maxQuantity,12);
 assert.deepEqual(productWrite.packPrices,{3:null,5:50075,10:80000});assert.deepEqual(productWrite.preorder,configured.preorder);assert.deepEqual(productWrite.sale,{enabled:true,percentOff:20,starts:'2099-01-01T00:00:00.000Z',ends:'2099-01-04T00:00:00.000Z'});
 assert.equal(productNames(h),'true');assert(button(h,'Refresh administration').props.disabled);assert.equal(productPanel(h).props.busy,false);assert.equal(reports.length,1);assert.equal(reads(),1,'Failed inventory write does not accept a replacement snapshot');

 // Shipping has its own save-and-verify panel. The store Settings save sends only
 // program/pack fields, so it can never overwrite shipping services or prices.
 reset();h=mount({initialTab:'settings'});await flush(h);allowedMutation='admin-config';
 settingsForm(h).props.onChangeCapture();h.render();const shippingSettings=find(h,n=>n.type===AdminShippingSettings);assert.equal(shippingSettings.props.busy,false);assert.deepEqual(shippingSettings.props.config,fixture().config);
 apiImpl=async action=>action==='admin-config'?{message:'Synthetic shipping settings saved'}:fixture();
 await settingsForm(h).props.onSubmit({preventDefault(){},currentTarget:{fields:{pack3:'10',pack5:'15',pack10:'20'}}});h.render();
 assert.deepEqual(calls.find(c=>c.action==='admin-config').body,{expectedVersion:'fixture-version',presalesEnabled:false,rewardsEnabled:false,affiliateEnabled:false,packDiscounts:{3:10,5:15,10:20}});
 assert.equal(button(h,'Refresh administration').props.disabled,false);assert.equal(mutations(),1);

 // Independent settings saves clear only their submitted revisions and keep unrelated drafts.
 reset();h=mount({initialTab:'settings'});await flush(h);
 let alertsPanel=find(h,n=>n.type===AdminOrderAlerts), shippingPanel=find(h,n=>n.type===AdminShippingSettings);
 const emailRevision=alertsPanel.props.onDraft('email');h.render();
 const telegramRevision=alertsPanel.props.onDraft('telegram');h.render();
 alertsPanel.props.onSaved('email',emailRevision);h.render();assert(button(h,'Refresh administration').props.disabled,'Telegram edits remain protected after saving email recipients');
 const newerTelegramRevision=alertsPanel.props.onDraft('telegram');h.render();
 alertsPanel.props.onSaved('telegram',telegramRevision);h.render();assert(button(h,'Refresh administration').props.disabled,'An old save cannot clear newer edits');
 alertsPanel.props.onSaved('telegram',newerTelegramRevision);h.render();assert(!button(h,'Refresh administration').props.disabled,'Saving the actual last draft unlocks administration');
 shippingPanel=find(h,n=>n.type===AdminShippingSettings);const shippingRevision=shippingPanel.props.onDraft();h.render();assert(button(h,'Refresh administration').props.disabled,'Shipping changes participate in parent draft protection');
 shippingPanel.props.onSaved(shippingRevision,{...fixture().config,freeShippingAt:25000},'updated-version');h.render();assert(!button(h,'Refresh administration').props.disabled);assert.equal(find(h,n=>n.type===AdminShippingSettings).props.config.freeShippingAt,25000);assert.equal(find(h,n=>n.type===AdminShippingSettings).props.version,'updated-version','Other settings forms use the accepted save revision');

 // COA config/send delegates stay under parent draft, single-flight and owner guards.
 reset();h=mount({initialTab:'requests'});await flush(h);
 let coa=find(h,n=>n.type===CoaAutomation);assert.equal(coa.props.busy,false);assert.equal(coa.props.dirty,false);assert.deepEqual(coa.props.requests,fixture().requests,'Outbox uses already-loaded request identities');
 coa.props.onDraft();h.render();assert.equal(find(h,n=>n.type===CoaAutomation).props.dirty,true);
 const beforeCoaReads=reads();await coa.props.onProcess('fixture-request');assert.equal(reads(),beforeCoaReads);assert.equal(mutations(),0);
 allowedMutation='admin-coa-config';apiImpl=async action=>action==='admin-coa-config'?{message:'Fixture config saved'}:fixture();
 await find(h,n=>n.type===CoaAutomation).props.onSave({preventDefault(){},currentTarget:{fields:{enabled:'on',replyTo:'reply@example.invalid',notifyTo:''}}});h.render();
 assert.deepEqual(calls.find(c=>c.action==='admin-coa-config').body,{enabled:true,replyTo:'reply@example.invalid',notifyTo:null,businessTo:null});assert.equal(find(h,n=>n.type===CoaAutomation).props.dirty,false);
 allowedMutation='admin-coa-process';const coaProcess=deferred();apiImpl=action=>action==='admin-coa-process'?coaProcess.promise:Promise.resolve(fixture());
 coa=find(h,n=>n.type===CoaAutomation);const sending=coa.props.onProcess('fixture-request');coa.props.onProcess('fixture-request');h.render();
 assert.equal(calls.filter(c=>c.action==='admin-coa-process').length,1);assert.equal(find(h,n=>n.type===CoaAutomation).props.busy,true);
 coaProcess.resolve({message:'Fixture accepted, not delivered'});await sending;h.render();assert.equal(find(h,n=>n.type===CoaAutomation).props.busy,false);
 const staleCoa=find(h,n=>n.type===CoaAutomation).props;state.store.customer=ownerB;apiImpl=async()=>fixture('Owner B');h.render();await flush(h);const callCount=calls.length;
 staleCoa.onDraft();await staleCoa.onProcess('fixture-request');await staleCoa.onSave(event());assert.equal(calls.length,callCount);
 assert.equal(find(h,n=>n.type===CoaAutomation).props.dirty,false);

 // RequestInbox delegates retain the exact snapshot status and parent mutation guards.
 reset();h=mount({initialTab:'requests'});await flush(h);
 let inbox=find(h,n=>n.type===RequestInbox);assert.deepEqual(inbox.props.requests,fixture().requests);assert.equal(inbox.props.busy,false);assert.equal(inbox.props.dirty,false);assert.equal(inbox.props.refreshing,false);
 const initialInbox=inbox.props;settingsForm(h).props.onChangeCapture();h.render();assert.equal(find(h,n=>n.type===RequestInbox).props.dirty,true);
 await initialInbox.onStatus(initialInbox.requests[0],'resolved');await assert.rejects(()=>initialInbox.onPrepareReply({id:'fixture-request',mode:'ai',expectedRevision:null}));assert.equal(mutations(),0);
 button(h,'Discard unsaved edits').props.onClick();h.render();
 const waitingRead=deferred();apiImpl=()=>waitingRead.promise;button(h,'Refresh administration').props.onClick();h.render();inbox=find(h,n=>n.type===RequestInbox);assert.equal(inbox.props.refreshing,true);
 await inbox.props.onStatus(inbox.props.requests[0],'spam');await assert.rejects(()=>inbox.props.onPrepareReply({id:'fixture-request',mode:'ai',expectedRevision:null}));assert.equal(mutations(),0);
 waitingRead.resolve(fixture());await flush(h);
 allowedMutation='admin-request';const requestAction=deferred();apiImpl=action=>action==='admin-request'?requestAction.promise:Promise.resolve(fixture());
 inbox=find(h,n=>n.type===RequestInbox);const captured=inbox.props;const marking=captured.onStatus(captured.requests[0],'in_progress');captured.onStatus(captured.requests[0],'spam');h.render();
 assert.equal(mutations(),1);assert(find(h,n=>n.type===RequestInbox).props.busy);assert.deepEqual(calls.find(c=>c.action==='admin-request').body,{id:'fixture-request',status:'in_progress',expectedStatus:'new'});
 requestAction.resolve({message:'Synthetic request updated'});await marking;h.render();assert.equal(find(h,n=>n.type===RequestInbox).props.busy,false);
 const countAfterStatus=calls.length;await captured.onStatus(captured.requests[0],'resolved');assert.equal(calls.length,countAfterStatus,'A detached pre-refresh callback cannot change a newer request snapshot');
 allowedMutation='admin-request-reply';const inboxSend=deferred();apiImpl=action=>action==='admin-request-reply'?inboxSend.promise:Promise.resolve(fixture());inbox=find(h,n=>n.type===RequestInbox);
 const input={id:'fixture-request',mode:'staff',body:'Synthetic reply.',expectedRevision:null};
 const processing=inbox.props.onPrepareReply(input);await assert.rejects(()=>inbox.props.onPrepareReply(input));h.render();assert.equal(calls.filter(c=>c.action==='admin-request-reply').length,1);assert(find(h,n=>n.type===RequestInbox).props.busy);
 const reply={id:'fixture-request',status:'queued',revision:1};inboxSend.resolve({reply});assert.deepEqual(await processing,reply);h.render();assert(!find(h,n=>n.type===RequestInbox).props.busy);
 const staleInbox=find(h,n=>n.type===RequestInbox).props;state.store.customer=ownerB;apiImpl=async()=>fixture('New inbox owner');h.render();await flush(h);const inboxCount=calls.length;
 await staleInbox.onStatus(staleInbox.requests[0],'resolved');await assert.rejects(()=>staleInbox.onPrepareReply(input));assert.equal(calls.length,inboxCount,'Earlier-owner inbox actions are inert');

 // The actual reply editor remains mounted through tabs, and clears at authorization boundaries.
 reset();const replyFixture=()=>({...fixture(),requests:[{id:'reply-roundtrip',kind:'contact',status:'new',created:0,data:{name:'Synthetic request',email:'reply@example.invalid',subject:'Synthetic question',message:'Synthetic original'}}]});
 apiImpl=async()=>replyFixture();h=mount({initialTab:'requests'});await flush(h);
 let child=null,childKey=null;
 const reconcileInbox=()=>{
  const panel=nodes(h.tree).find(n=>n.type===TabsContent&&n.props.value==='requests');
  const tab=nodes(h.tree).find(n=>n.type===Tabs)?.props.value;
  // Radix mounts selected content; forceMount explicitly retains inactive content.
  const present=panel&&(panel.props.forceMount||tab==='requests');
  if(!present){child?.unmount();child=null;childKey=null;return null;}
  const item=nodes(panel).find(n=>n.type===RequestInbox);assert(item);
  const key=item.key;
  if(child&&childKey!==key){child.unmount();child=null;}
  // This composer-lifetime fixture uses the supplied snapshot; paged reads are exercised in request-desk-v1.
  const inboxProps={...item.props,onLoadQueue:undefined};
  if(!child){child=mount(inboxProps,RequestInbox);childKey=key;}else{child.props=inboxProps;child.render();}
  return panel;
 };
 let panel=reconcileInbox();await flush(child);assert.equal(panel.props.forceMount,true);assert.equal(panel.props.hidden,false);assert.equal(child.props.activeTab,true);
 find(child,n=>n.type==='button'&&n.props['aria-controls']==='request-reply-reply-roundtrip').props.onClick();child.render();
 const replyField=name=>find(child,n=>n.type==='textarea'&&n.props.name===name);
 replyField('replyBody').props.onChange({target:{value:'Synthetic unsaved reply'}});child.render();
 replyField('replyInstruction').props.onChange({target:{value:'Synthetic unsaved instruction'}});child.render();
 const sameChild=child;
 find(h,n=>n.type===Tabs).props.onValueChange('orders');h.render();panel=reconcileInbox();
 assert.equal(panel.props.hidden,true,'Inactive content stays hidden');assert.equal(child.props.activeTab,false,'Hidden Requests must suspend its poller');assert.equal(child,sameChild,'Tab switch retains the editor instance');
 find(h,n=>n.type===Tabs).props.onValueChange('requests');h.render();panel=reconcileInbox();
 assert.equal(panel.props.hidden,false);assert.equal(child.props.activeTab,true,'Returning to Requests resumes its poller');assert.equal(replyField('replyBody').props.value,'Synthetic unsaved reply');assert.equal(replyField('replyInstruction').props.value,'Synthetic unsaved instruction');assert.equal(mutations(),0);
 // Changing administrators immediately removes the protected subtree and its local draft.
 state.store.customer=ownerB;h.render();assert.equal(reconcileInbox(),null);await flush(h);reconcileInbox();
 assert.notEqual(child,sameChild);find(child,n=>n.type==='button'&&n.props['aria-controls']==='request-reply-reply-roundtrip').props.onClick();child.render();assert.equal(replyField('replyBody').props.value,'');assert.equal(replyField('replyInstruction').props.value,'');
 // A refreshed role with no requests permission must not retain a hidden inbox.
 apiImpl=async()=>({...replyFixture(),role:'fulfillment',permissions:permissionModule.permissionsFor('fulfillment')});button(h,'Refresh administration').props.onClick();await flush(h);assert.equal(reconcileInbox(),null);
 state.store.customer=null;h.render();assert.equal(h.tree.type,AuthPage);assert.equal(reconcileInbox(),null);

 // Failed reads persist and retry remains a single-flight GET, never a mutation.
 reset();apiImpl=async()=>{throw Error('Simulated admin read outage');};h=mount();await flush(h);
 assert.match(alerts(h),/Store administration could not load/);assert(!text(h.tree).includes('Loading store administration…'));assert.equal(reads(),1);
 const held=deferred();apiImpl=()=>held.promise;const retry=button(h,'Retry administration').props.onClick;retry();retry();h.render();assert.equal(reads(),2);assert(button(h,'Refreshing administration…').props.disabled);assert.match(alerts(h),/could not load/);
 held.reject(Error('Simulated repeated read outage'));await flush(h);assert.equal(button(h,'Retry administration').props.disabled,false);
 apiImpl=async()=>fixture();button(h,'Retry administration').props.onClick();await flush(h);assert(text(h.tree).includes('Snapshot A'));assert.equal(alerts(h),'');assert.equal(mutations(),0);assert.equal(refreshCalls,0);h.unmount();

 // Provider/readiness failure is recoverable, and unauthorized views never read admin.
 reset({ready:false,loadError:'Simulated access read failure'});h=mount();assert.match(alerts(h),/Administrator access could not load/);assert.equal(reads(),0);
 const access=deferred();refreshImpl=()=>access.promise;const retryAccess=button(h,'Retry administrator access').props.onClick;const attempt=retryAccess();retryAccess();h.render();assert.equal(refreshCalls,1);assert(button(h,'Retrying access…').props.disabled);access.reject(Error('Simulated access outage'));await attempt;h.render();assert.match(alerts(h),/could not load/);
 refreshImpl=async()=>{state.ready=true;state.loadError='';};await button(h,'Retry administrator access').props.onClick();await flush(h);await flush(h);assert(text(h.tree).includes('Snapshot A'));assert.equal(reads(),1);
 for(const store of [{admin:false,customer:null},{admin:false,customer:ownerA}]){reset({store});h=mount();await flush(h);assert.equal(reads(),0);assert.equal(h.tree.type,store.customer?Blank:AuthPage);}

 // Malformed success is a recoverable failure instead of a false empty report/crash.
 reset();apiImpl=async()=>({config:{},products:[]});h=mount();await flush(h);assert.match(alerts(h),/could not load/);assert(!text(h.tree).includes('No orders received'));

 // A saved change followed by failed refresh keeps last data; retry only rereads.
 reset();h=mount();await flush(h);allowedMutation='admin-config';apiImpl=async action=>{if(action==='admin-config')return{message:'Simulated save'};throw Error('Simulated follow-up read outage');};
 await settingsForm(h).props.onSubmit(event());h.render();assert.equal(mutations(),1);assert.equal(refreshCalls,1);assert.deepEqual(successes,['Simulated save']);assert(text(h.tree).includes('Snapshot A'));assert.match(alerts(h),/could not refresh.*last loaded information/);
 const recovery=deferred();apiImpl=()=>recovery.promise;const savedRetry=button(h,'Retry administration').props.onClick;savedRetry();savedRetry();assert.equal(mutations(),1);recovery.resolve(fixture('Snapshot refreshed'));await flush(h);assert(text(h.tree).includes('Snapshot refreshed'));assert.equal(alerts(h),'');assert.equal(mutations(),1);

 // Inline actions preserve their payloads and never replay after a follow-up read failure.
 for(const action of ['campaign','request','reconcile']){
  reset();h=mount();await flush(h);allowedMutation='admin-'+action;
  apiImpl=async method=>{if(method===allowedMutation)return{message:'Simulated action confirmed'};throw Error('Simulated inline refresh failure');};
  if(action==='campaign'){const view=find(h,n=>n.type===AdminPresales);await view.props.onChange(view.props.campaigns[0],{active:true});}
  if(action==='request'){const inbox=find(h,n=>n.type===RequestInbox);await inbox.props.onStatus(inbox.props.requests[0],'resolved');}
  if(action==='reconcile')await queue(h).change('reconcile',{id:'fixture-order'},d=>infos.push(d.message||d.status));
  h.render();assert.equal(mutations(),1);assert.match(alerts(h),/could not refresh/);assert(text(h.tree).includes('Snapshot A'));
  const write=calls.find(c=>c.action===allowedMutation);
  if(action==='campaign')assert.equal(write.body.active,true);
  if(action==='request')assert.deepEqual(write.body,{id:'fixture-request',status:'resolved',expectedStatus:'new'});
  if(action==='reconcile'){assert.deepEqual(write.body,{id:'fixture-order'});assert.deepEqual(infos,['Simulated action confirmed']);}
  apiImpl=async()=>fixture('Inline read recovered');button(h,'Retry administration').props.onClick();await flush(h);
  assert.equal(mutations(),1);assert(text(h.tree).includes('Inline read recovered'));assert.equal(alerts(h),'');
 }

 // Failed mutation is never automatically repeated and does not erase valid data.
 reset();h=mount();await flush(h);allowedMutation='admin-config';apiImpl=async()=>{throw Error('Simulated save rejected');};await settingsForm(h).props.onSubmit(event());h.render();assert.equal(mutations(),1);assert.equal(reads(),1);assert.equal(successes.length,0);assert.equal(reports.length,1);assert(text(h.tree).includes('Snapshot A'));

 // A newer action-triggered snapshot wins over a previously requested read.
 reset();h=mount();await flush(h);const oldRead=deferred();apiImpl=()=>oldRead.promise;shippingDone(h)();h.render();allowedMutation='admin-config';apiImpl=async action=>action==='admin-config'?{}:fixture('Newer snapshot');await settingsForm(h).props.onSubmit(event());h.render();assert(text(h.tree).includes('Newer snapshot'));oldRead.reject(Error('Simulated stale read failure'));await flush(h);assert.equal(alerts(h),'');assert(text(h.tree).includes('Newer snapshot'));

 // Mask old data synchronously, clear editing/search/settings and block old actions, including manual refresh.

 reset();h=mount();await flush(h);editFirst(h);productPanel(h).props.onQuery('Snapshot');h.render();assert.equal(productNames(h),'true');
 const staleRefresh=button(h,'Refresh administration').props.onClick;
 const priorCampaign=find(h,n=>n.type===AdminPresales).props.onChange;
 const staleForm=settingsForm(h).props.onSubmit,staleCampaign=()=>priorCampaign(fixture().campaigns[0],{active:true}),staleRequest=find(h,n=>n.type===RequestInbox).props.onStatus,staleShipping=shippingDone(h);
 const oldOwnerRead=deferred();apiImpl=()=>oldOwnerRead.promise;staleShipping();const newerOwnerRead=deferred();apiImpl=()=>newerOwnerRead.promise;state.store.customer=ownerB;h.render();assert(!text(h.beforeEffects).includes('Snapshot A'));assert(!text(h.tree).includes('Snapshot A'));const count=calls.length;
 staleRefresh();await staleForm(event());await staleCampaign();await staleRequest(fixture().requests[0],'resolved');await staleShipping();assert.equal(calls.length,count);
 oldOwnerRead.resolve(fixture('Old owner leaked'));await flush(h);assert(!text(h.tree).includes('Old owner leaked'));newerOwnerRead.resolve(fixture('Snapshot B'));await flush(h);assert(text(h.tree).includes('Snapshot B'));assert.equal(productNames(h),'false');assert.equal(productPanel(h).props.query,'');

 // A -> B -> A does not revive an older tenure or let its failure overwrite A.
 reset();const a1=deferred(),b=deferred(),a2=deferred();apiImpl=()=>a1.promise;h=mount();apiImpl=()=>b.promise;state.store.customer=ownerB;h.render();apiImpl=()=>a2.promise;state.store.customer=ownerA;h.render();a1.resolve(fixture('Old A'));await flush(h);assert(!text(h.tree).includes('Old A'));a2.resolve(fixture('Current A'));await flush(h);b.reject(Error('Stale B'));await flush(h);assert(text(h.tree).includes('Current A'));assert.equal(alerts(h),'');

 // Sign-out, lost role/readiness, unmount and effect replay discard late responses.
 // Same customer identity with a changed staff role is a new authorization scope.
 reset();h=mount();await flush(h);const beforeRoleReads=reads();const roleRead=deferred();apiImpl=()=>roleRead.promise;
 state.store.staffRole='catalog';state.store.permissions=['catalog:write'];h.render();assert(!nodes(h.tree).some(n=>n.type===RequestInbox),'old privileged section unmounts immediately');
 roleRead.resolve({...fixture('Catalog snapshot'),role:'catalog',permissions:['catalog:write']});await flush(h);assert.equal(reads(),beforeRoleReads+1);assert(!nodes(h.tree).some(n=>n.type===RequestInbox));
 reset();h=mount();await flush(h);apiImpl=async()=>{throw Object.assign(Error('Access changed'),{status:403});};await button(h,'Refresh administration').props.onClick();await flush(h);assert(!nodes(h.tree).some(n=>n.type===RequestInbox));assert(text(h.tree).includes('access changed'));assert(refreshCalls>0);
 for(const transition of ['signout','role','readiness']){reset();const pending=deferred();apiImpl=()=>pending.promise;h=mount();if(transition==='signout')state.store.customer=null;else if(transition==='role')state.store.admin=false;else state.ready=false;h.render();pending.resolve(fixture('Stale private snapshot'));await flush(h);assert(!text(h.tree).includes('Stale private snapshot'));assert.equal(reads(),1);}
 for(const reject of [false,true]){reset();const pending=deferred();apiImpl=()=>pending.promise;h=mount();h.unmount();const writes=h.writes;if(reject)pending.reject(Error('Unmounted read'));else pending.resolve(fixture());await flush();assert.equal(h.writes,writes);assert.equal(reports.length,0);}
 reset();const beforeReplay=deferred(),afterReplay=deferred();apiImpl=()=>beforeReplay.promise;h=mount();apiImpl=()=>afterReplay.promise;h.replay();beforeReplay.resolve(fixture('Discarded replay'));await flush(h);assert(!text(h.tree).includes('Discarded replay'));afterReplay.resolve(fixture('Replay current'));await flush(h);assert(text(h.tree).includes('Replay current'));

 // An old owner's completed mutation cannot toast, reload, or clear B's action lock.
 reset();h=mount();await flush(h);allowedMutation='admin-config';const oldAction=deferred();apiImpl=()=>oldAction.promise;const oldSave=settingsForm(h).props.onSubmit(event());
 state.store.customer=ownerB;apiImpl=async()=>fixture('Owner B active');h.render();await flush(h);const newAction=deferred();apiImpl=()=>newAction.promise;const newSave=settingsForm(h).props.onSubmit(event());h.render();assert(button(h,'Save store settings').props.disabled);const before=calls.length;
 oldAction.resolve({message:'Old owner save'});await oldSave;await flush(h);assert.equal(calls.length,before);assert.equal(successes.length,0);assert.equal(refreshCalls,0);assert(button(h,'Save store settings').props.disabled);
 apiImpl=async()=>fixture('Owner B refreshed');newAction.resolve({message:'Current save'});await newSave;h.render();assert.deepEqual(successes,['Current save']);assert.equal(refreshCalls,1);assert.equal(button(h,'Save store settings').props.disabled,false);assert(text(h.tree).includes('Owner B refreshed'));
 hosts.forEach(x=>x.unmount());console.log('Admin discovery/read recovery passed: actual routing/default tabs, the left-hand section list with its dropdowns, exact email destinations/sign-in retention/tab exit, bounded read-only inbox snapshots, healthy empty-to-two-order GET refresh, draft protection/read races, independent saves, failure retention, owner/role/tenure/unmount/replay and stale handler boundaries. All fixtures isolated; no live I/O.');
})().catch(error=>{console.error(error);process.exitCode=1});
