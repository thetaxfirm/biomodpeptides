/* Discovery navigation uses real catalog facts; rendering never runs browser effects. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '..');
const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function (name, parent, ...rest) {
  return resolveFilename.call(this, name.startsWith('@/') ? path.join(root, name.slice(2)) : name, parent, ...rest);
};
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText, filename);
// CSS is not evaluated by this HTML-only renderer; preserve module class names.
require.extensions['.css'] = module => { module.exports = new Proxy({}, { get: (_, key) => key === '__esModule' ? false : String(key) }); };
const { products, money } = require('../lib/catalog.ts');
const { productReviewBlocks, seoConfig, mayIndex } = require('../lib/seo-policy.ts');
const publication = require('../lib/seo-publication-v1.json');
const { eligibleDiscovery, orderHomeVials, relatedResearchProducts, otherVialSizes } = require('../lib/product-discovery.ts');
const { HomeVials } = require('../components/store/home-vials.tsx');
const { Header, nav } = require('../components/store/header.tsx');
const { StoreProvider } = require('../components/store/provider.tsx');
const before = JSON.stringify(products);
const reviewed = publication.productSlugs.filter(slug => !productReviewBlocks[slug]).sort();
assert.equal(reviewed.length, 37, 'GHK-Cu, CJC-1295 No DAC and Run & Gun (Nov 2 2026) join the 17 reviewed targets; 8 sprays, 6 softgels and the acetic acid solution follow (Nov 14 2026); ZENITH and NOCTIS follow (Dec 7 2026)');
const vials = products.filter(product => product.categories.some(category => category.slug === 'research-compounds'));
const ordered = orderHomeVials(products);
assert.equal(products.length, 52, 'SS-31 50 mg and the unavailable Wolverine 20 mg have independent catalog records');
assert.equal(ordered.length, 33);
assert.deepEqual(ordered.map(product => product.id).sort((a, b) => a - b), vials.map(product => product.id).sort((a, b) => a - b), 'All original vial members remain present');
// The home grid orders vials; reviewed sprays, softgels and supplies are listed elsewhere.
const reviewedVials = reviewed.filter(slug => vials.some(vial => vial.slug === slug));
assert.deepEqual(ordered.slice(0, reviewedVials.length).map(product => product.slug).sort(), reviewedVials);
assert(ordered.slice(reviewedVials.length).every(product => !eligibleDiscovery(product)), 'Unreviewed products remain after the reviewed group');
assert(ordered.every(product => products.includes(product)), 'Home order preserves the supplied product objects');
assert.deepEqual(orderHomeVials(products), ordered, 'Ordering is deterministic');
for (const product of products) {
  assert.equal(eligibleDiscovery(product), publication.productSlugs.includes(product.slug) && !productReviewBlocks[product.slug]);
  const related = relatedResearchProducts(product, products);
  assert(related.length <= 3);
  assert(related.every(candidate => candidate.id !== product.id && eligibleDiscovery(candidate) && candidate.categories[0]?.slug === product.categories[0]?.slug));
  assert(!related.some(candidate => /heat/i.test(candidate.slug)), product.slug + ': no held HEAT recommendation');
  assert.deepEqual(relatedResearchProducts(product, products), related, product.slug + ': deterministic links');
  assert.deepEqual(relatedResearchProducts(product, products, 0), []);
}
// Sprays and softgels use the same rotation as vials, so every published one is linked from sibling
// pages instead of all pages repeating the first three (which left five sprays with no sibling link).
for (const category of ['spray-products', 'softgels']) {
  const members = products.filter(product => product.categories[0]?.slug === category);
  const inbound = new Map();
  for (const product of members) for (const candidate of relatedResearchProducts(product, products)) inbound.set(candidate.slug, (inbound.get(candidate.slug) || 0) + 1);
  for (const product of members.filter(eligibleDiscovery)) assert((inbound.get(product.slug) || 0) >= 2, product.slug + ': linked from at least two sibling pages');
}
assert(!fs.readFileSync(path.join(__dirname, '../components/store/catalog.tsx'), 'utf8').includes("v.categories[0]?.slug === p.categories[0]?.slug).slice(0, 3)"), 'product page uses the shared related-product rotation for every category');
const ten = products.find(product => product.slug === 'mots-c-10mg');
const forty = products.find(product => product.slug === 'mots-c-40mg');
for (const [current, sibling] of [[ten, forty], [forty, ten]]) {
  assert.deepEqual(otherVialSizes(current, products), [ten, forty], 'Explicit sizes have stable 10/40 order');
  assert.equal(relatedResearchProducts(current, products)[0], sibling, 'Exact MOTS size sibling comes first');
  assert.deepEqual(otherVialSizes(current, products.filter(product => product.id !== sibling.id)), [], 'Incomplete size pairs are not offered');
}
const ssTen = products.find(product => product.slug === 'ss-31-10mg');
const ssFifty = products.find(product => product.slug === 'ss-31-50mg');
assert(ssTen && ssFifty);
for (const [current, sibling] of [[ssTen, ssFifty], [ssFifty, ssTen]]) {
  assert.deepEqual(otherVialSizes(current, products), [ssTen, ssFifty], 'Confirmed SS-31 sizes have stable 10/50 order');
  assert.equal(relatedResearchProducts(current, products)[0], sibling, 'Exact SS-31 size sibling comes first');
  assert.deepEqual(otherVialSizes(current, products.filter(product => product.id !== sibling.id)), [], 'Incomplete SS-31 pairs are not offered');
}
const heldFamilies = [['wolverine-10mg', 'wolverine-20mg'], ['heat-r-20mg', 'heat-r-30mg']].map(slugs => slugs.map(slug => products.find(product => product.slug === slug)));
const indexConfig = seoConfig({ SEO_PUBLIC_ORIGIN: 'https://trybiomod.com', SEO_INDEXING_ENABLED: 'true', SEO_PUBLIC_LAUNCH_APPROVED: 'true', SEO_REVIEWED_PRODUCT_SLUGS: products.map(product => product.slug).join(',') });
for (const family of heldFamilies) {
  assert(family.every(Boolean), 'Each confirmed size has an independent catalog record');
  for (const current of family) {
    assert.deepEqual(otherVialSizes(current, products), family, current.slug + ': ordinary size browsing works independently of organic review');
    assert(!eligibleDiscovery(current), current.slug + ': size navigation does not approve organic promotion');
    assert(!mayIndex('/product/' + current.slug, new URLSearchParams(), indexConfig), current.slug + ': the existing review hold still prevents indexing');
    assert(relatedResearchProducts(current, products).every(eligibleDiscovery), current.slug + ': related recommendations remain reviewed');
    assert.deepEqual(otherVialSizes(current, products.filter(product => product.id !== family.find(candidate => candidate.id !== current.id).id)), [], 'Incomplete held families are not guessed');
  }
}
const familyIds = [ten, forty, ssTen, ssFifty, ...heldFamilies.flat()].map(product => product.id);
for (const product of products.filter(product => !familyIds.includes(product.id))) assert.deepEqual(otherVialSizes(product, products), [], product.slug + ': no inferred equivalence');
// Deliberately altered in-memory values stand for a current runtime catalog snapshot.
// Returning source-file prices or stock here would erase the runtime values.
const dynamic = products.map(product => ({ ...product, price: product.price + 1, inStock: false, stockQuantity: 0 }));
const dynamicSizes = otherVialSizes(ten, dynamic);
assert.equal(dynamicSizes[0], dynamic.find(product => product.id === ten.id));
assert.equal(dynamicSizes[1], dynamic.find(product => product.id === forty.id));
assert.equal(dynamicSizes[1].stockQuantity, 0);
assert.equal(relatedResearchProducts(ten, dynamic)[0], dynamicSizes[1]);

const render = (child, catalog = products) => renderToStaticMarkup(React.createElement(StoreProvider, { initialCatalog: catalog }, child));
const cardSlugs = html => [...html.matchAll(/<h3><a href="\/product\/([^"]+)"/g)].map(match => match[1]);
const home = render(React.createElement(HomeVials, { products: ordered }));
const initialLinks = [...new Set([...home.matchAll(/href="\/product\/([^"]+)"/g)].map(match => match[1]))].sort();
const homeCards = [...home.matchAll(/<article class="product-card">([\s\S]*?)<\/article>/g)].map(match => match[1]);
assert.equal(homeCards.length, reviewedVials.length, 'Every eligible vial is rendered before Load more');
assert.deepEqual(homeCards.map(card => card.match(/<h3><a href="\/product\/([^"]+)"/)?.[1]), ordered.filter(eligibleDiscovery).map(product => product.slug));
assert(initialLinks.every(slug => reviewed.includes(slug)), 'Initial cards and alternate-size links exclude held products');
assert(home.includes(`Showing ${reviewedVials.length} of ${ordered.length} lyophilized vials`));
assert(initialLinks.includes('thymosin-alpha-1-10mg'), 'Thymosin Alpha-1 has a crawlable homepage link without a click');
assert(home.includes('Load more lyophilized vials'), 'The remaining vial members retain the existing Load more control');
// The home page features eight vial cards; every other reviewed vial keeps a plain link.
const featuredHome = render(React.createElement(HomeVials, { products: ordered, featured: 8 }));
assert.deepEqual(cardSlugs(featuredHome), ordered.filter(eligibleDiscovery).slice(0, 8).map(product => product.slug), 'Featured mode renders the first eight reviewed vials as cards');
assert(featuredHome.includes(`Showing 8 of ${ordered.length} lyophilized vials`));
const featuredLinks = new Set([...featuredHome.matchAll(/href="\/product\/([^"]+)"/g)].map(match => match[1]));
for (const slug of reviewedVials) assert(featuredLinks.has(slug), slug + ' keeps a crawlable home page link in featured mode');
assert([...featuredLinks].every(slug => reviewed.includes(slug)), 'Featured cards and the link list exclude held products');
assert(fs.readFileSync(path.join(root, 'app/page.tsx'), 'utf8').includes('<HomeVials featured={8}'), 'The home page uses featured mode');
// Cover changing catalog sizes without promoting held products just to fill 16 slots.
const eligibleVials = ordered.filter(eligibleDiscovery);
const heldVials = ordered.filter(product => !eligibleDiscovery(product));
const heldSale = { ...heldVials[0], price: 123, inStock: true, purchasable: true,
  activeSale: { percentOff: 91, basePrice: 12300, ends: '2099-12-31T23:59:59.000Z' } };
for (const count of [0, 1, 16, eligibleVials.length]) {
  for (const held of [[], [heldSale, ...heldVials.slice(1)]]) {
    // Interleave holds first to verify the component enforces its own discovery order.
    const catalog = [...held, ...eligibleVials.slice(0, count)];
    const snapshot = JSON.stringify(catalog);
    const html = render(React.createElement(HomeVials, { products: catalog }), catalog);
    assert.deepEqual(cardSlugs(html), eligibleVials.slice(0, count).map(product => product.slug), `${count} eligible vials: no missing or held initial cards`);
    assert(html.includes(`Showing ${count} of ${catalog.length} lyophilized vials`));
    assert.equal(html.includes('Load more lyophilized vials'), held.length > 0, 'Load more exists exactly when undisplayed vials remain');
    assert(!html.includes('Sale · 91%'), 'A sale never moves a held product into initial discovery');
    assert.equal(JSON.stringify(catalog), snapshot, 'Discovery leaves supplied runtime records untouched');
  }
}
const dynamicHtml = render(React.createElement(HomeVials, { products: dynamic }), dynamic);
assert.deepEqual(cardSlugs(dynamicHtml), eligibleVials.map(product => product.slug));
assert(dynamicHtml.includes(money(dynamic.find(product => product.id === ten.id).price)), 'Rendered cards use supplied runtime prices');

// Isolate only this component's state hook to exercise its real Load more callback
// and prop updates. Product cards still render through React with the real provider;
// browser effects, network requests, and checkout actions never run.
const homeFilename = path.join(root, 'components/store/home-vials.tsx');
const homeModule = new Module(homeFilename, module);
homeModule.filename = homeFilename;
homeModule.paths = Module._nodeModulePaths(root);
const homeRequire = homeModule.require.bind(homeModule);
let extraState;
homeModule.require = name => name === 'react' ? { ...React, useState: initial => {
  if (extraState === undefined) extraState = typeof initial === 'function' ? initial() : initial;
  return [extraState, update => { extraState = typeof update === 'function' ? update(extraState) : update; }];
} } : homeRequire(name);
homeModule._compile(ts.transpileModule(fs.readFileSync(homeFilename, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText, homeFilename);
const statefulHome = catalog => homeModule.exports.HomeVials({ products: catalog });
const loadMore = tree => {
  if (!React.isValidElement(tree)) return null;
  if (tree.type === 'button' && tree.props['aria-controls'] === 'home-vial-grid') return tree;
  return React.Children.toArray(tree.props.children).map(loadMore).find(Boolean) || null;
};
statefulHome([eligibleVials[0], ...heldVials]);
let tree = statefulHome([...heldVials, ...eligibleVials]);
assert.deepEqual(cardSlugs(render(tree)), eligibleVials.map(product => product.slug), 'An enlarged eligible catalog appears without remounting or clicking');
tree = statefulHome([heldSale, eligibleVials[0]]);
assert.deepEqual(cardSlugs(render(tree, [heldSale, eligibleVials[0]])), [eligibleVials[0].slug], 'A smaller eligible catalog does not expose held sale cards through stale state');
const allHeld = products.filter(product => !eligibleDiscovery(product));
// A fixed 35 held cards (cycled, fresh ids) give exactly three extra pages however many
// holds are released later.
const extraVials = Array.from({ length: 35 }, (_, index) => ({ ...allHeld[index % allHeld.length], id: 900000 + index, categories: eligibleVials[0].categories }));
const pagingCatalog = [...eligibleVials.slice(0, 1), ...extraVials];
tree = statefulHome(pagingCatalog);
loadMore(tree).props.onClick();
tree = statefulHome(pagingCatalog);
assert.equal(cardSlugs(render(tree, pagingCatalog)).length, 17, 'Load more adds one existing 16-card page');
assert(loadMore(tree), 'More than one extra page retains the control');
loadMore(tree).props.onClick();
loadMore(statefulHome(pagingCatalog)).props.onClick();
tree = statefulHome(pagingCatalog);
assert.equal(cardSlugs(render(tree, pagingCatalog)).length, pagingCatalog.length, 'Load more caps at the actual catalog length');
assert.equal(loadMore(tree), null, 'The control disappears after the final page');
assert.equal(cardSlugs(render(statefulHome([]), [])).length, 0, 'Empty replacement data cannot retain stale cards');

assert(nav.some(([label, href]) => label === 'Research Vials' && href === '/shop'));
assert(nav.some(([label, href]) => label === 'COAs & testing' && href === '/testing'));
const header = render(React.createElement(Header));
assert(!header.includes('/shop?category=research-compounds'));
assert(header.includes('href="/shop"') && header.includes('COAs &amp; testing'));
assert.equal(JSON.stringify(products), before, 'Discovery and rendering leave all 52 product records unchanged');
// Render the actual homepage route too, so a missing helper call cannot pass merely
// because HomeVials was handed a preordered list by this test. Only request-specific
// SEO and the unrelated home FAQ are isolated from server/browser dependencies.
const pageFilename = path.join(root, 'app/page.tsx');
const pageModule = new Module(pageFilename, module);
pageModule.filename = pageFilename;
pageModule.paths = Module._nodeModulePaths(root);
const pageRequire = pageModule.require.bind(pageModule);
pageModule.require = name => name === '@/lib/seo' ? {
  requestSEO: async () => ({}), routeStructuredData: async () => null, jsonLd: JSON.stringify,
} : name === '@/components/store/content' ? { FAQ: () => null } : pageRequire(name);
pageModule._compile(ts.transpileModule(fs.readFileSync(pageFilename, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText, pageFilename);
(async () => {
  const page = render(await pageModule.exports.default({ searchParams: Promise.resolve({}) }));
  const featured = [...new Set([...page.matchAll(/href="\/product\/([^"]+)"/g)].map(match => match[1]))].sort();
  assert(featured.every(slug => reviewed.includes(slug)), 'Actual homepage cards and size links remain reviewed');
  assert(page.includes(`Showing 8 of ${ordered.length} lyophilized vials`));
  const cards = [...page.matchAll(/<article class="product-card">([\s\S]*?)<\/article>/g)].map(match => match[1]);
  const vialCards = cardSlugs(page).filter(slug => reviewedVials.includes(slug));
  assert.deepEqual(vialCards, ['bpc-157-10mg', 'ghk-cu-50mg', 'mots-c-10mg', 'mots-c-40mg', 'aod-9604-10mg', 'ss-31-10mg', 'ss-31-50mg', 'cjc-1295-no-dac-10mg'], 'Actual homepage features eight reviewed vials as cards, curated ones first');
  for (const slug of reviewedVials) assert(featured.includes(slug), slug + ' keeps an initial homepage link');
  const formatCards = cardSlugs(page).filter(slug => !reviewedVials.includes(slug));
  assert.equal(formatCards.length, 4, 'Actual homepage shows two softgels and two sprays');
  assert(formatCards.includes('forge-bpc-157-spray') && formatCards.some(slug => slug.startsWith('softgel-')), 'Softgels and sprays each have homepage cards');
  assert(featured.includes('thymosin-alpha-1-10mg'), 'The current 17th eligible vial is linked in the actual initial homepage');
  // Every reviewed softgel and spray keeps a crawlable home page link: two cards per
  // format and the rest as plain links, with no held product among them.
  for (const [category, label, count] of [['softgels', 'More softgels', 6], ['spray-products', 'More sprays', 10]]) {
    const members = products.filter(product => product.categories.some(item => item.slug === category) && eligibleDiscovery(product));
    assert.equal(members.length, count, category + ': reviewed members');
    for (const product of members) assert(featured.includes(product.slug), product.slug + ' keeps an initial homepage link');
    const list = page.match(new RegExp('<nav class="home-vial-index" aria-label="' + label + '"><p>' + label + '</p><ul>([\\s\\S]*?)</ul></nav>'));
    assert(list, label + ' list is rendered');
    const listed = [...list[1].matchAll(/<li><a href="\/product\/([^"]+)">([^<]+)<\/a><\/li>/g)];
    assert.equal(listed.length, count - 2, label + ': every reviewed product past the two cards is listed once');
    assert(listed.every(([, slug]) => members.some(product => product.slug === slug) && !formatCards.includes(slug)), label + ': listed products are reviewed members without a card');
    assert(listed.every(([, , text]) => text.trim().length > 3 && !/heat/i.test(text)), label + ': link text names the product');
  }

  const tenIndex = cards.findIndex(card => card.includes('<h3><a href="/product/mots-c-10mg">'));
  const fortyIndex = cards.findIndex(card => card.includes('<h3><a href="/product/mots-c-40mg">'));
  assert(tenIndex >= 0 && fortyIndex === tenIndex + 1, 'MOTS-c sizes are adjacent on the actual homepage');
  const ssTenIndex = cards.findIndex(card => card.includes('<h3><a href="/product/ss-31-10mg">'));
  const ssFiftyIndex = cards.findIndex(card => card.includes('<h3><a href="/product/ss-31-50mg">'));
  assert(ssTenIndex > fortyIndex, 'Both SS-31 sizes appear in the initial homepage selection');
  assert.equal(ssFiftyIndex, ssTenIndex + 1, 'SS-31 sizes are adjacent on the homepage');
  for (const [index, current, sibling] of [[tenIndex, ten, forty], [fortyIndex, forty, ten], [ssTenIndex, ssTen, ssFifty], [ssFiftyIndex, ssFifty, ssTen]]) {
    assert(cards[index].includes('class="card-other-size" href="/product/' + sibling.slug + '"'), 'Each size-family card links directly to the other size');
    assert(cards[index].includes('aria-label="Save ' + current.name + ' to wishlist"'), 'Wishlist retains the current card SKU');
    assert(cards[index].includes(money(current.price)), 'The size cross-link cannot replace this card price');
  }
  assert(!page.includes('/shop?category=research-compounds'), 'Actual home research links use the canonical catalog');
  assert.equal(JSON.stringify(products), before);
  console.log('PASS: eight featured vial cards with every eligible vial linked initially, including Thymosin Alpha-1; softgel and spray cards; empty/small/16/17-item and held-sale cases; catalog updates and Load more pagination; adjacent MOTS-c and SS-31 size pairs; holds, runtime values, canonical navigation and catalog records preserved');
})().catch(error => { console.error(error); process.exitCode = 1; });
