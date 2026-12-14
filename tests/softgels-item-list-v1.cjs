/* The softgel page names and lists the softgels search engines may index, and no others.
 * Its description names every published softgel and each compound that softgel lists, and
 * nothing that belongs only to a held softgel. Its structured data is a CollectionPage with an
 * ItemList of the published softgel pages in catalog order, the way /shop lists the catalog.
 * No network, credentials or data writes. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText, filename);
const { products, productFormat } = require('../lib/catalog.ts');
const publication = require('../lib/seo-publication-v1.json');
const { seoConfig, pageInfo, sitemapPaths, indexableProducts } = require('../lib/seo-policy.ts');
const { lastmodFor } = require('../lib/sitemap-lastmod.ts');
const origin = publication.origin;
const env = { SEO_PUBLIC_ORIGIN: origin, SEO_PUBLIC_LAUNCH_APPROVED: 'true', SEO_INDEXING_ENABLED: 'true', SEO_REVIEWED_PRODUCT_SLUGS: publication.productSlugs.join(',') };
const config = seoConfig(env);
const snapshot = { verified: true, products: products.map(product => ({ ...product })) };
const originalLoad = Module._load;
global.fetch = async () => { throw new Error('Network forbidden in search tests'); };
Module._load = function(request, parent, isMain) {
  if (parent?.filename.endsWith('/lib/commerce.ts') && request === './runtime') return {
    runtime: () => env, setting: async (key, fallback) => fallback,
    all: async () => { throw new Error('Unexpected database read'); }, one: async () => { throw new Error('Unexpected database read'); },
  };
  if (parent?.filename.endsWith('/lib/seo.ts')) {
    if (request === './runtime') return { runtime: () => env };
    if (request === 'next/headers') return { headers: async () => new Map([['host', new URL(origin).host]]) };
    if (request === './public-catalog') return { publicCatalog: async () => snapshot };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { routeStructuredData } = require('../lib/seo.ts');

(async () => {
  const softgels = products.filter(p => productFormat(p) === 'Softgels');
  const listed = indexableProducts(config).filter(p => productFormat(p) === 'Softgels');
  const held = softgels.filter(p => !listed.includes(p));
  assert(listed.length >= 2 && held.length >= 1, 'the catalog has published and held softgels');
  assert(sitemapPaths(config).includes('/softgels'));

  // Description: every published softgel by its mark, with the compounds its page title or
  // identity names; nothing that only a held softgel carries; search-result length.
  const { description } = pageInfo('/softgels');
  assert(description.length >= 70 && description.length <= 165, 'description length ' + description.length);
  assert(!/peptide|dos(e|ing)\b|capsule for|supplement/i.test(description), 'no peptide, dosing or supplement wording');
  for (const p of listed) assert(description.includes(p.name), p.name + ' is named');
  for (const p of held) assert(!description.includes(p.name), p.name + ' is held and must not be named');
  for (const compound of ['BPC-157 Arginate', 'KPV', 'AOD 9604', 'Pinealon', 'Epitalon', 'Tesofensine', 'Dihexa', 'J-147', 'O-304'])
    assert(description.includes(compound), compound);
  // Each named compound belongs to a published softgel; the held softgels' own compounds are absent.
  const text = p => [p.name, p.slug, p.identity || ''].join(' ').toLowerCase();
  const key = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const compound of ['BPC-157', 'KPV', 'AOD 9604', 'Pinealon', 'Tesofensine', 'Dihexa', 'J-147'])
    assert(listed.some(p => key(text(p)).includes(key(compound))), compound + ' belongs to a published softgel');
  for (const word of ['GHK-Cu', 'AHK-Cu', 'Astaxanthin', 'Methylene']) {
    assert(held.some(p => key(text(p)).includes(key(word))) && !listed.some(p => key(text(p)).includes(key(word))), word + ' belongs only to a held softgel');
    assert(!description.includes(word), word + ' is not named');
  }

  // Structured data: CollectionPage whose main entity is the ItemList of the published softgel pages.
  const data = await routeStructuredData('/softgels', config);
  const page = data['@graph'].find(item => item['@id'] === origin + '/softgels#page');
  assert.deepEqual(page['@type'], ['WebPage', 'CollectionPage']);
  assert.deepEqual(page.mainEntity, { '@id': origin + '/softgels#products' });
  assert.equal(page.description, description);
  const lists = data['@graph'].filter(item => item['@type'] === 'ItemList');
  assert.equal(lists.length, 1);
  const list = lists[0];
  assert.equal(list['@id'], origin + '/softgels#products');
  assert.equal(list.name, 'RUO softgels');
  assert.equal(list.numberOfItems, listed.length);
  assert.deepEqual(list.itemListElement, listed.map((p, index) => ({ '@type': 'ListItem', position: index + 1,
    name: pageInfo('/product/' + p.slug).name, url: origin + '/product/' + p.slug })));
  for (const p of held) assert(!JSON.stringify(data).includes('/product/' + p.slug), p.slug + ' is held and must not be listed');
  for (const entry of list.itemListElement) assert(sitemapPaths(config).includes(entry.url.slice(origin.length)), entry.url + ' is in the sitemap');
  assert(!/peptide/i.test(JSON.stringify(list)), 'no peptide wording');

  // The shop list is unchanged, and the preview origin emits nothing.
  const shop = await routeStructuredData('/shop', config);
  assert.equal(shop['@graph'].find(item => item['@type'] === 'ItemList').name, 'Research compounds');
  assert.equal(await routeStructuredData('/softgels', seoConfig()), null);
  assert(lastmodFor('/softgels') >= '2026-12-14', 'the softgel page is dated for this change');
  console.log('PASS: /softgels names and lists the ' + listed.length + ' published softgels and none of the ' + held.length + ' held ones');
})().catch(error => { console.error(error); process.exit(1); });
