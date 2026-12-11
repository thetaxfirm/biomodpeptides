/* A product that lists several CAS numbers shows a reference table with one row per compound
 * (name, CAS, formula, molecular weight, PubChem record), and only when every CAS number the
 * catalog lists for it belongs to a published compound reference that lists the product. A salt
 * form or a compound with no reference record means no table. HTML-only render with stubbed SEO
 * dependencies: no network, credentials or data writes. */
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
require.extensions['.css'] = module => { module.exports = new Proxy({}, { get: (_, key) => key === '__esModule' ? false : String(key) }); };
global.fetch = async () => { throw new Error('Network forbidden in product compound table tests'); };

const publication = require('../lib/seo-publication-v1.json');
const env = { SEO_PUBLIC_ORIGIN: publication.origin, SEO_PUBLIC_LAUNCH_APPROVED: 'true', SEO_INDEXING_ENABLED: 'true', SEO_REVIEWED_PRODUCT_SLUGS: publication.productSlugs.join(',') };
const { products } = require('../lib/catalog.ts');
const snapshot = { verified: true, products: products.map(product => ({ ...product })) };
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (parent?.filename.endsWith('/lib/commerce.ts') && request === './runtime') return { runtime: () => env, setting: async (key, fallback) => fallback,
    all: async () => { throw new Error('Unexpected database read'); }, one: async () => { throw new Error('Unexpected database read'); } };
  if (parent?.filename.endsWith('/lib/seo.ts')) {
    if (request === './runtime') return { runtime: () => env };
    if (request === 'next/headers') return { headers: async () => new Map([['host', new URL(publication.origin).host]]) };
    if (request === './public-catalog') return { publicCatalog: async () => snapshot };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { seoConfig, sitemapPaths } = require('../lib/seo-policy.ts');
const { compounds, publishedCompound, referenceDataFor, referenceListFor, pubchemUrl } = require('../lib/compound-reference.ts');
const { eligibleDiscovery } = require('../lib/product-discovery.ts');
const { lastmodFor } = require('../lib/sitemap-lastmod.ts');
const { routeStructuredData } = require('../lib/seo.ts');
const { StoreProvider } = require('../components/store/provider.tsx');
const { ProductResearchDetails } = require('../components/store/product-research-details.tsx');
const render = product => renderToStaticMarkup(React.createElement(StoreProvider, { initialCatalog: products }, React.createElement(ProductResearchDetails, { product })));
const section = html => (/<section[^>]*aria-labelledby="product-compounds-heading"[^>]*>(.*?)<\/section>/.exec(html) || [])[1] || '';
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();
const config = seoConfig(env);
const sitemap = sitemapPaths(config);
const changedOn = '2026-11-30';

(async () => {
  const shown = [];
  for (const product of products) {
    const html = render(product), block = section(html), route = '/product/' + product.slug;
    const listed = (product.casNumber || '').split('/').map(x => x.trim()).filter(Boolean);
    // Expected rows are worked out here from the catalog and the reference records, not from the helper.
    const rows = listed.map(cas => compounds.find(c => c.cas === cas && c.products.includes(product.slug) && publishedCompound(c)));
    const expected = eligibleDiscovery(product) && listed.length > 1 && rows.every(Boolean) ? rows : [];
    if (!expected.length) {
      assert(!html.includes('product-compounds-heading'), route + ' shows no compound table');
      if (listed.length < 2 || !eligibleDiscovery(product)) assert.deepEqual(eligibleDiscovery(product) ? referenceListFor(product) : [], [], route + ' has no compound list');
      continue;
    }
    shown.push(product.slug);
    assert.deepEqual(referenceListFor(product), expected, route + ' lists its compounds in catalog order');
    assert.equal(referenceDataFor(product), undefined, route + ' never borrows a single compound section');
    assert(!html.includes('product-reference-heading'), route + ' shows the table, not the single-compound section');
    const body = [...block.matchAll(/<tr>(.*?)<\/tr>/g)].map(m => m[1]).filter(row => /<td>/.test(row));
    assert.equal(body.length, listed.length, route + ' has one row per CAS number the catalog lists');
    expected.forEach((c, i) => {
      const cells = [...body[i].matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map(m => text(m[1]));
      assert.deepEqual(cells, [c.name, c.cas, c.formula, c.weight + ' g/mol', 'CID ' + c.cid], route + ' row ' + (i + 1));
      assert.equal(c.cas, listed[i], route + ' row ' + (i + 1) + ' CAS agrees with the catalog');
      assert(body[i].includes(`href="/compounds/${c.slug}"`) && sitemap.includes('/compounds/' + c.slug), route + ' links the indexed ' + c.name + ' reference page');
      assert(body[i].includes(`href="${pubchemUrl(c)}"`), route + ' links the PubChem record for ' + c.name);
      assert(product.identity.toLowerCase().replace('epithalon', 'epitalon').includes(c.name.toLowerCase()), route + ': catalog identity names ' + c.name + ' (' + product.identity + ')');
    });
    assert.equal((block.match(/<th scope="col">/g) || []).length, 5, route + ' column headings');
    assert(/describe each compound, not a lot and not the amount of each compound in this product/.test(text(block)), route + ' separates reference values from lot results and amounts');
    assert(/href="\/testing[^"]*"[^>]*>its batch record</.test(block), route + ' links its batch record');
    assert(!/peptide|dos(e|age|ing)\b|treat|cure|inject|patient|therap|\bmg\b.*per/i.test(text(block).replace(/\d+ mg/g, '')), route + ' table section stays factual');
    // The Product markup carries molecular values only for single-compound products.
    const graph = sitemap.includes(route) ? (await routeStructuredData(route, config))['@graph'] : [];
    assert.equal((graph.find(node => node['@type'] === 'Product')?.additionalProperty || []).filter(x => /^Molecular/.test(x.name)).length, 0, route + ' carries no single molecular markup');
    assert(sitemap.includes(route), route + ' is indexed');
    assert(lastmodFor(route) >= changedOn, `${route} gained its compound table on ${changedOn} but is dated ${lastmodFor(route)}`);
  }
  // Pinned so a catalog or reference edit that adds or removes a page is reviewed, not silent.
  assert.deepEqual(shown.slice().sort(), ['klow-spray', 'run-gun-10mg', 'softgel-delta-pinealon-epithalon', 'softgel-nexus-dihexa-j-147', 'zenith-semax-selank-spray']);
  const at = slug => products.find(p => p.slug === slug);
  assert.deepEqual(referenceListFor(at('klow-spray')).map(c => c.slug), ['ghk-cu', 'bpc-157', 'kpv']);
  assert.deepEqual(referenceListFor(at('run-gun-10mg')).map(c => c.slug), ['ipamorelin', 'cjc-1295-no-dac']);
  // BIONIC lists the BPC-157 CAS number for its arginate salt, which the BPC-157 reference does not claim,
  // and IGNITE lists a compound with no reference record: one unmatched number means no table at all.
  for (const slug of ['softgel-bionic-bpc-157-arginate-kpv-vitamin-e', 'ignite-pt-141-oxy-spray']) {
    assert(eligibleDiscovery(at(slug)) && /\//.test(at(slug).casNumber), slug + ' is a published multi-compound product');
    assert.deepEqual(referenceListFor(at(slug)), [], slug + ' shows no partial table');
  }
  // The new references are linked from the pages that relate them: Ipamorelin from the growth hormone
  // axis collection's compounds, and those pages carry the date of the change.
  const { collections, collectionCompounds, relatedCompounds } = require('../lib/collections.ts');
  const axis = collections.find(c => c.slug === 'growth-hormone-axis');
  assert(collectionCompounds(axis).some(c => c.slug === 'ipamorelin') && collectionCompounds(axis).some(c => c.slug === 'cjc-1295-no-dac'), 'a two-compound member brings both references');
  for (const slug of ['aod-9604', 'cjc-1295-no-dac', 'tesamorelin']) {
    assert(relatedCompounds(compounds.find(c => c.slug === slug)).some(c => c.slug === 'ipamorelin'), slug + ' links the Ipamorelin reference');
    assert(lastmodFor('/compounds/' + slug) >= changedOn, slug + ' dated for its new related link');
  }
  assert(lastmodFor('/collections/growth-hormone-axis') >= changedOn, 'collection dated for its new compound row');
  // Held or unpublished multi-compound products show nothing.
  for (const product of products.filter(p => /\//.test(p.casNumber || '') && !eligibleDiscovery(p))) assert(!render(product).includes('product-compounds-heading'), product.slug + ' is not published');
  console.log(`product compound table: ${shown.length} multi-compound product pages state each listed compound's reference values`);
})().catch(error => { console.error(error); process.exit(1); });
