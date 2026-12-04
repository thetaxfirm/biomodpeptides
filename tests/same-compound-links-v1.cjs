/* A published product page links the other published products that list the same compound
 * (FORGE Spray to the BPC-157 10 mg vial and back), worked out from the compound reference
 * records. Held or unpublished products are never linked, a product never links itself, and
 * the sentence says the products are separate. HTML-only render: no network or data writes. */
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
global.fetch = async () => { throw new Error('Network forbidden in same-compound link tests'); };

const publication = require('../lib/seo-publication-v1.json');
const holds = require('../lib/product-specification-review-v1.json');
const { products } = require('../lib/catalog.ts');
const { compounds } = require('../lib/compound-reference.ts');
const { eligibleDiscovery } = require('../lib/product-discovery.ts');
const { StoreProvider } = require('../components/store/provider.tsx');
const { ProductResearchDetails } = require('../components/store/product-research-details.tsx');
const render = product => renderToStaticMarkup(React.createElement(StoreProvider, { initialCatalog: products }, React.createElement(ProductResearchDetails, { product })));
const text = html => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
// Expected links come from the publication list and the reference records, not from the helper.
const open = slug => publication.productSlugs.includes(slug) && !holds[slug] && products.some(p => p.slug === slug && eligibleDiscovery(p));
const blocks = html => [...html.matchAll(/<p data-same-compound="([^"]+)">(.*?)<\/p>/g)].map(m => ({ compound: m[1], html: m[2], links: [...m[2].matchAll(/href="\/product\/([^"]+)"/g)].map(x => x[1]) }));

let pagesWithLinks = 0, linkCount = 0;
for (const product of products) {
  const route = '/product/' + product.slug, found = blocks(render(product));
  const expected = !open(product.slug) ? [] : compounds.filter(c => c.products.includes(product.slug))
    .map(c => ({ compound: c, links: c.products.filter(slug => slug !== product.slug && open(slug)) })).filter(x => x.links.length);
  assert.deepEqual(found.map(b => [b.compound, b.links]), expected.map(x => [x.compound.slug, x.links]), route + ' links exactly the other published products of each compound it lists');
  for (const [i, block] of found.entries()) {
    assert(!block.links.includes(product.slug), route + ' never links itself');
    assert(text(block.html).startsWith('Other Biomod products that list ' + expected[i].compound.name + ': '), route + ' names the shared compound');
    assert(text(block.html).endsWith('Each is a separate product with its own contents and batch record.'), route + ' says the products are separate');
    assert(!/peptide/i.test(text(block.html)), route + ' keeps the wording rule');
    linkCount += block.links.length;
  }
  if (found.length) pagesWithLinks++;
}
const page = slug => blocks(render(products.find(p => p.slug === slug)));
assert(page('forge-bpc-157-spray').some(b => b.compound === 'bpc-157' && b.links.includes('bpc-157-10mg')), 'FORGE Spray links the BPC-157 10 mg vial');
assert(/<a href="\/product\/bpc-157-10mg">BPC-157 10 mg vial<\/a>/.test(render(products.find(p => p.slug === 'forge-bpc-157-spray'))), 'the vial link carries the compound and strength');
assert(page('bpc-157-10mg').some(b => b.links.includes('forge-bpc-157-spray') && b.links.includes('klow-spray')), 'BPC-157 10 mg links FORGE and KLOW sprays');
assert.deepEqual(page('klow-spray').map(b => b.compound).sort(), ['bpc-157', 'ghk-cu', 'kpv'], 'KLOW Spray has one line per compound it lists');
const held = products.filter(p => !open(p.slug));
assert(held.length > 0, 'fixture includes held products');
for (const product of held) assert.deepEqual(page(product.slug), [], product.slug + ' (held) shows no same-compound links');
assert(pagesWithLinks >= 10 && linkCount >= 20, 'links are present across the catalog');
console.log(`same-compound-links-v1: ${pagesWithLinks} product pages, ${linkCount} links`);
