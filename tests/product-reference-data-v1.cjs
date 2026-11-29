/* A product page states its compound's reference values (formula, molecular weight, sequence,
 * other names, PubChem record) only when the catalog lists that one CAS number for the product.
 * The values are the compound reference data, the Product markup carries the same formula and
 * weight, and blends, multi-compound products and held products show nothing. HTML-only render
 * with stubbed SEO dependencies: no network, credentials or data writes. */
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
global.fetch = async () => { throw new Error('Network forbidden in product reference data tests'); };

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
const { compounds, publishedCompound, referenceDataFor, pubchemUrl } = require('../lib/compound-reference.ts');
const { eligibleDiscovery } = require('../lib/product-discovery.ts');
const { lastmodFor } = require('../lib/sitemap-lastmod.ts');
const { routeStructuredData } = require('../lib/seo.ts');
const { StoreProvider } = require('../components/store/provider.tsx');
const { ProductResearchDetails } = require('../components/store/product-research-details.tsx');
const render = product => renderToStaticMarkup(React.createElement(StoreProvider, { initialCatalog: products }, React.createElement(ProductResearchDetails, { product })));
const section = html => (/<section[^>]*aria-labelledby="product-reference-heading"[^>]*>(.*?)<\/section>/.exec(html) || [])[1] || '';
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const facts = html => Object.fromEntries([...html.matchAll(/<dt>(.*?)<\/dt><dd>(.*?)<\/dd>/g)].map(m => [text(m[1]).trim(), text(m[2]).trim()]));
const config = seoConfig(env);
const sitemap = sitemapPaths(config);
const changedOn = '2026-11-28';

(async () => {
  const shown = [];
  for (const product of products) {
    const html = render(product), block = section(html), route = '/product/' + product.slug;
    const listed = compounds.filter(c => c.products.includes(product.slug));
    const singleCas = /^[0-9]+-[0-9]+-[0-9]$/.test((product.casNumber || '').trim());
    const expected = eligibleDiscovery(product) && singleCas && listed.length && publishedCompound(listed[0]) && listed[0].cas === product.casNumber.trim() ? listed[0] : undefined;
    const graph = sitemap.includes(route) ? (await routeStructuredData(route, config))['@graph'] : [];
    const markup = (graph.find(node => node['@type'] === 'Product')?.additionalProperty || []).filter(x => /^Molecular/.test(x.name));
    if (!expected) {
      assert(!html.includes('product-reference-heading'), route + ' shows no reference section');
      assert.equal(markup.length, 0, route + ' carries no molecular markup');
      // A product that lists several CAS numbers never borrows one compound's values.
      if (/\//.test(product.casNumber || '')) assert.equal(referenceDataFor(product), undefined, route + ' is multi-compound');
      continue;
    }
    shown.push(product.slug);
    assert.equal(referenceDataFor(product), expected);
    assert.equal(listed.length, 1, route + ' belongs to exactly one compound');
    const c = expected, f = facts(block);
    assert(block.includes(`${c.name} reference data</h2>`), route + ' heading names the compound');
    assert.equal(f['Molecular formula'], c.formula, route + ' formula');
    assert.equal(f['Molecular weight'], c.weight + ' g/mol', route + ' weight');
    assert.equal(f['CAS number'], c.cas, route + ' CAS');
    assert.equal(f['CAS number'], product.casNumber.trim(), route + ' CAS agrees with the catalog');
    assert.equal(f['PubChem record'], 'CID ' + c.cid);
    assert(block.includes(`href="${pubchemUrl(c)}"`), route + ' links the PubChem record');
    if (c.sequence) assert.equal(f[c.residues ? `Sequence (${c.residues} residues)` : 'Sequence'], c.sequence, route + ' sequence');
    else assert(!Object.keys(f).some(key => key.startsWith('Sequence')), route + ' invents no sequence');
    assert.equal(f['Also listed as'], c.aliases.join(', '), route + ' other names');
    // The values are labeled as reference data for the compound, with the lot's own record linked.
    assert(/describe the compound, not a lot/.test(text(block)), route + ' separates reference values from lot results');
    assert(/href="\/testing[^"]*"[^>]*>its batch record</.test(block), route + ' links its batch record');
    assert(block.includes(`href="/compounds/${c.slug}"`) && sitemap.includes('/compounds/' + c.slug), route + ' links its indexed reference page');
    assert(!/peptide|dos(e|age|ing)\b|treat|cure|inject|patient|therap/i.test(text(block)), route + ' reference section stays factual');
    assert.deepEqual(markup.map(x => [x.name, x.value]), [['Molecular formula', c.formula], ['Molecular weight', c.weight]], route + ' markup matches the page');
    assert.equal(markup[1].unitText, 'g/mol');
    assert(sitemap.includes(route), route + ' is indexed');
    assert(lastmodFor(route) >= changedOn, `${route} gained reference data on ${changedOn} but is dated ${lastmodFor(route)}`);
  }
  // The pages are pinned so a catalog edit that adds or removes one is reviewed, not silent.
  assert.deepEqual(shown.slice().sort(), ['aod-9604-10mg', 'apex-semax-spray', 'bpc-157-10mg', 'cjc-1295-no-dac-10mg', 'dsip-10mg', 'epitalon-50mg', 'equil-selank-spray', 'flux-nad-spray',
    'forge-bpc-157-spray', 'ghk-cu-50mg', 'glow-spray', 'glutathione-reduced-l-glutathione', 'kisspeptin-10mg', 'kpv-10mg', 'mots-c-10mg', 'mots-c-40mg', 'nad-500mg', 'pt-141-10mg', 'selank',
    'semax', 'softgel-chisel-aod-9604', 'softgel-eraser-tesofensine', 'softgel-sculptor-atx-304', 'solara-melanotan-ii-spray', 'ss-31-10mg', 'ss-31-50mg', 'tesamorelin-10mg', 'thymosin-alpha-1-10mg']);
  // November 29, 2026: the SOLARA spray and the ERASER and SCULPTOR softgels each list one CAS number, and
  // their compounds gained reference records that day, so the three pages joined the list and carry that date.
  for (const slug of ['softgel-eraser-tesofensine', 'softgel-sculptor-atx-304', 'solara-melanotan-ii-spray'])
    assert(lastmodFor('/product/' + slug) >= '2026-11-29', slug + ' gained reference data on 2026-11-29 but is dated ' + lastmodFor('/product/' + slug));
  for (const slug of ['klow-spray', 'run-gun-10mg', 'softgel-bionic-bpc-157-arginate-kpv-vitamin-e', 'softgel-delta-pinealon-epithalon', 'ignite-pt-141-oxy-spray'])
    assert(!shown.includes(slug), slug + ' lists more than one compound and shows no single reference');
  console.log(`product reference data: ${shown.length} product pages state their compound's reference values`);
})().catch(error => { console.error(error); process.exit(1); });
