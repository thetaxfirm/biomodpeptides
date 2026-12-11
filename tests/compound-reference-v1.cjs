/* Compound reference, comparison and lot-lookup pages: identifiers agree with the catalog, titles fit
 * the result line, every page is in the sitemap while its products are published, the pages render one
 * h1 with links only to published products, and the FAQPage markup repeats the visible questions.
 * HTML-only render with stubbed SEO dependencies: no network, credentials or data writes. */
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
global.fetch = async () => { throw new Error('Network forbidden in compound reference tests'); };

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
const { seoConfig, sitemapPaths, mayIndex, pageInfo, productReviewBlocks } = require('../lib/seo-policy.ts');
const { compounds, comparisons, compoundQuestions, publishedCompound, compoundForProduct } = require('../lib/compound-reference.ts');
const { eligibleDiscovery, productHeading } = require('../lib/product-discovery.ts');
const { routeStructuredData } = require('../lib/seo.ts');
const { StoreProvider } = require('../components/store/provider.tsx');
const { CompoundIndex, CompoundPage, ComparisonPage, VerifyCoa } = require('../components/store/compound-reference.tsx');
const { ProductResearchDetails } = require('../components/store/product-research-details.tsx');
const config = seoConfig(env);
const render = child => renderToStaticMarkup(React.createElement(StoreProvider, { initialCatalog: products }, child));
const productLinks = html => [...new Set([...html.matchAll(/href="\/product\/([^"#?]+)"/g)].map(m => m[1]))];
const disclaimer = 'Biomod does not provide dosing or medical advice.';
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const validCas = cas => { const m = /^(\d{2,7})-(\d\d)-(\d)$/.exec(cas); return Boolean(m) && (m[1] + m[2]).split('').reverse().reduce((s, d, i) => s + (i + 1) * Number(d), 0) % 10 === Number(m[3]); };

(async () => {
  const sitemap = sitemapPaths(config);
  const blendOnly = ['dihexa', 'ipamorelin', 'j-147', 'pinealon'];
  for (const c of compounds) {
    assert(validCas(c.cas), c.slug + ' CAS check digit');
    for (const slug of c.products) assert(products.some(p => p.slug === slug), c.slug + ': ' + slug + ' exists');
    const single = products.find(p => p.slug === c.products[0]);
    // A compound sold only inside a multi-compound product (November 30, 2026) must be one of the CAS
    // numbers that product lists; every other compound still equals its single-compound product's CAS.
    if (blendOnly.includes(c.slug)) assert(single.casNumber.split('/').map(x => x.trim()).includes(c.cas) && /\//.test(single.casNumber), c.slug + ': CAS is one the catalog lists for ' + single.slug);
    else assert.equal(single.casNumber, c.cas, c.slug + ': CAS agrees with the catalog listing');
    assert(/^C\d+H\d+/.test(c.formula) && /^\d+(\.\d+)?$/.test(c.weight) && c.cid > 0, c.slug + ' molecular data');
    if (c.sequence && c.residues && !c.sequence.includes('·')) assert.equal((c.sequence.match(/[A-Z][a-z]{2}/g) || []).length, c.residues, c.slug + ' residue count');
    const info = pageInfo('/compounds/' + c.slug);
    assert((info.title + ' | Biomod').length <= 60, c.slug + ' title fits: ' + info.title);
    assert(info.description.length <= 160, c.slug + ' description length');
    assert(publishedCompound(c), c.slug + ' has a published product');
    assert(mayIndex('/compounds/' + c.slug, new URLSearchParams(), config) && sitemap.includes('/compounds/' + c.slug), c.slug + ' indexed and in the sitemap');

    const html = render(React.createElement(CompoundPage, { slug: c.slug }));
    assert.equal((html.match(/<h1\b/g) || []).length, 1, c.slug + ': one h1');
    assert(html.includes(c.formula) && html.includes(c.cas) && html.includes(c.weight + ' g/mol'), c.slug + ': reference data visible');
    assert(html.includes('https://pubchem.ncbi.nlm.nih.gov/compound/' + c.cid), c.slug + ': PubChem source linked');
    const links = productLinks(html);
    assert(links.length > 0 && links.every(slug => c.products.includes(slug)), c.slug + ': links only its own products');
    assert(links.every(slug => !productReviewBlocks[slug] && publication.productSlugs.includes(slug)), c.slug + ': no held product linked');
    assert(!/peptide|dos(e|ing)\b|inject|reconstitut/i.test(text(html).replace(disclaimer, '')), c.slug + ': no peptide, dosing or handling wording');

    // Question markup repeats the visible questions and answers.
    const visible = [...html.matchAll(/<h3>([^<]+)<\/h3><p>([^<]+)<\/p>/g)].map(m => text(m[1]).trim());
    const data = await routeStructuredData('/compounds/' + c.slug, config);
    const faq = data['@graph'].find(node => node['@type'] === 'FAQPage');
    assert(faq, c.slug + ' FAQPage');
    assert.deepEqual(faq.mainEntity.map(q => q.name), visible, c.slug + ': FAQPage questions match the page');
    const expected = compoundQuestions(c, c.products.map(slug => products.find(p => p.slug === slug)).filter(eligibleDiscovery).map(productHeading));
    assert.deepEqual(faq.mainEntity.map(q => q.acceptedAnswer.text), expected.map(q => q.answer));
    assert(data['@graph'].some(node => node['@type'] === 'BreadcrumbList'), c.slug + ' breadcrumbs');
  }
  // Run & Gun is a blend: it links to the CJC-1295 No DAC reference, which lists it after the single vial.
  assert.deepEqual(compounds.find(c => c.slug === 'cjc-1295-no-dac').products, ['cjc-1295-no-dac-10mg', 'run-gun-10mg']);
  // Sprays and softgels whose catalog identity names a referenced compound are listed under it, after the
  // vial, so the reference page links them and they link back (November 17, 2026). BIONIC holds BPC-157
  // arginate, a different salt, so it is listed under KPV only.
  const formats = { 'aod-9604': ['softgel-chisel-aod-9604'], 'bpc-157': ['forge-bpc-157-spray', 'klow-spray'], epitalon: ['softgel-delta-pinealon-epithalon'],
    'ghk-cu': ['glow-spray', 'klow-spray'], kpv: ['klow-spray', 'softgel-bionic-bpc-157-arginate-kpv-vitamin-e'], nad: ['flux-nad-spray'],
    'pt-141': ['ignite-pt-141-oxy-spray'], selank: ['equil-selank-spray', 'zenith-semax-selank-spray', 'noctis-blend-spray'], semax: ['apex-semax-spray', 'zenith-semax-selank-spray'],
    dsip: ['noctis-blend-spray'] };
  for (const [slug, listedFormats] of Object.entries(formats)) {
    const c = compounds.find(x => x.slug === slug);
    assert.deepEqual(c.products.slice(1), listedFormats, slug + ': spray and softgel listings follow the vial');
    for (const productSlug of listedFormats) {
      const p = products.find(x => x.slug === productSlug);
      const identity = p.identity.toLowerCase().replace('epithalon', 'epitalon');
      assert(identity.includes(c.name.toLowerCase()), productSlug + ': catalog identity names ' + c.name + ' (' + p.identity + ')');
      if (!publication.productSlugs.includes(productSlug) || productReviewBlocks[productSlug]) continue;
      assert(productLinks(render(React.createElement(CompoundPage, { slug }))).includes(productSlug), slug + ' reference page links ' + productSlug);
      const back = render(React.createElement(ProductResearchDetails, { product: p }));
      assert(back.includes('href="/compounds/' + compounds.find(x => x.products.includes(productSlug)).slug + '"'), productSlug + ' links back to a compound reference');
    }
  }
  // Lot headings and the products answer name sprays and softgels as their own page heading does
  // ("FORGE Spray 50 mg"), not as a bare brand word (November 18, 2026).
  const bpcHtml = render(React.createElement(CompoundPage, { slug: 'bpc-157' }));
  for (const heading of ['BPC-157 10 mg', 'FORGE Spray 50 mg', 'KLOW Spray 140 mg']) {
    assert(text(bpcHtml).includes(heading), 'bpc-157 reference names ' + heading);
  }
  const bpcFaq = (await routeStructuredData('/compounds/bpc-157', config))['@graph'].find(node => node['@type'] === 'FAQPage');
  assert(bpcFaq.mainEntity.some(q => q.acceptedAnswer.text.startsWith('BPC-157 10 mg, FORGE Spray 50 mg, KLOW Spray 140 mg.')), 'bpc-157 products answer uses sized headings');
  assert(!compounds.find(c => c.slug === 'bpc-157').products.includes('softgel-bionic-bpc-157-arginate-kpv-vitamin-e'), 'BPC-157 arginate is not listed as BPC-157');

  // November 29, 2026: reference records for the three single-compound sprays and softgels that had none.
  // Each value is pinned to the PubChem record found by the catalog's own CAS number that day, so a later
  // edit to either side is reviewed. O-304 and Tesofensine are not amino-acid sequences and state none.
  const { lastmodFor } = require('../lib/sitemap-lastmod.ts');
  const added = { 'melanotan-ii': ['121062-08-6', 92432, 'C50H69N15O9', '1024.2', 'solara-melanotan-ii-spray'], 'o-304': ['1261289-04-6', 50923806, 'C16H11Cl2N3O2S', '380.2', 'softgel-sculptor-atx-304'],
    tesofensine: ['195875-84-4', 11370864, 'C17H23Cl2NO', '328.3', 'softgel-eraser-tesofensine'] };
  for (const [slug, [casNumber, cid, formula, weight, productSlug]] of Object.entries(added)) {
    const c = compounds.find(x => x.slug === slug);
    assert(c, slug + ' reference record exists');
    assert.deepEqual([c.cas, c.cid, c.formula, c.weight, c.products], [casNumber, cid, formula, weight, [productSlug]], slug + ' matches its PubChem record');
    const p = products.find(x => x.slug === productSlug);
    assert(p.identity.toLowerCase().includes(c.name.toLowerCase()), productSlug + ': catalog identity names ' + c.name + ' (' + p.identity + ')');
    assert(lastmodFor('/compounds/' + slug) >= '2026-11-29', slug + ' page dated');
    assert(render(React.createElement(ProductResearchDetails, { product: p })).includes('href="/compounds/' + slug + '"'), productSlug + ' links its reference page');
  }
  assert(!compounds.find(c => c.slug === 'o-304').sequence && !compounds.find(c => c.slug === 'tesofensine').sequence, 'small molecules state no sequence');
  // ATX-304 is the catalog's own second name for O-304; PubChem does not list it as a synonym.
  assert(products.find(p => p.slug === 'softgel-sculptor-atx-304').identity.includes('ATX-304') && compounds.find(c => c.slug === 'o-304').aliases.includes('ATX-304'), 'ATX-304 alias comes from the catalog identity');
  assert(lastmodFor('/compounds') >= '2026-11-29', 'reference index dated for its three new entries');
  // The batch library links each record's compound reference, so it changed the same day (17 to 20 linked references live).
  assert(lastmodFor('/testing') >= '2026-11-29', 'batch library dated for its three new reference links');

  // November 30, 2026: reference records for four compounds sold only inside multi-compound products.
  // Each value is pinned to the PubChem record found by the catalog's own CAS number that day. J-147 is
  // not an amino-acid sequence and states none; Dihexa's sequence is the PubChem synonym, with no count.
  const blendAdded = { dihexa: ['1401708-83-5', 129010512, 'C27H44N4O5', '504.7', 'softgel-nexus-dihexa-j-147'], ipamorelin: ['170851-70-4', 9831659, 'C38H49N9O5', '711.9', 'run-gun-10mg'],
    'j-147': ['1146963-51-0', 25229652, 'C18H17F3N2O2', '350.3', 'softgel-nexus-dihexa-j-147'], pinealon: ['175175-23-2', 10273502, 'C15H26N6O8', '418.40', 'softgel-delta-pinealon-epithalon'] };
  assert.deepEqual(Object.keys(blendAdded).sort(), blendOnly);
  for (const [slug, [casNumber, cid, formula, weight, productSlug]] of Object.entries(blendAdded)) {
    const c = compounds.find(x => x.slug === slug);
    assert(c, slug + ' reference record exists');
    assert.deepEqual([c.cas, c.cid, c.formula, c.weight, c.products[0]], [casNumber, cid, formula, weight, productSlug], slug + ' matches its PubChem record');
    const p = products.find(x => x.slug === productSlug);
    assert(p.identity.toLowerCase().includes(c.name.toLowerCase()), productSlug + ': catalog identity names ' + c.name + ' (' + p.identity + ')');
    assert(lastmodFor('/compounds/' + slug) >= '2026-11-30', slug + ' page dated');
    assert(render(React.createElement(ProductResearchDetails, { product: p })).includes('href="/compounds/' + slug + '"'), productSlug + ' links its reference page');
  }
  assert(!compounds.find(c => c.slug === 'j-147').sequence && !compounds.find(c => c.slug === 'dihexa').residues, 'J-147 states no sequence; Dihexa states no residue count');
  assert.deepEqual([compounds.find(c => c.slug === 'ipamorelin').sequence, compounds.find(c => c.slug === 'pinealon').sequence], ['Aib-His-D-2-Nal-D-Phe-Lys-NH2', 'Glu-Asp-Arg']);
  // The leading reference of each product that already had one is unchanged by the new records.
  assert.equal(compoundForProduct('run-gun-10mg').slug, 'cjc-1295-no-dac');
  assert.equal(compoundForProduct('softgel-delta-pinealon-epithalon').slug, 'epitalon');
  assert.equal(compoundForProduct('ignite-pt-141-oxy-spray').slug, 'pt-141');
  assert(lastmodFor('/compounds') >= '2026-11-30' && lastmodFor('/testing') >= '2026-11-30', 'reference index and batch library dated for the four new references');

  // December 11, 2026: ZENITH and NOCTIS were published on December 7 but not listed under the compounds
  // their catalog identity names, so neither page had a reference link and no reference page linked them.
  // ZENITH lists exactly Semax and Selank and shows the two-row table; NOCTIS also lists two compounds
  // with no reference record, so it shows no table, only links for the three it shares.
  {
    const { referenceListFor } = require('../lib/compound-reference.ts');
    const { collections, collectionCompounds } = require('../lib/collections.ts');
    const at = slug => products.find(p => p.slug === slug);
    const listing = { 'zenith-semax-selank-spray': ['selank', 'semax'], 'noctis-blend-spray': ['dsip', 'pinealon', 'selank'] };
    for (const [productSlug, under] of Object.entries(listing)) {
      const p = at(productSlug);
      assert(publication.productSlugs.includes(productSlug) && !productReviewBlocks[productSlug] && eligibleDiscovery(p), productSlug + ' is published');
      assert.deepEqual(compounds.filter(c => c.products.includes(productSlug)).map(c => c.slug), under, productSlug + ' is listed under exactly the referenced compounds it names');
      const listedCas = p.casNumber.split('/').map(x => x.trim());
      const own = render(React.createElement(ProductResearchDetails, { product: p }));
      for (const slug of under) {
        const c = compounds.find(x => x.slug === slug);
        assert(listedCas.includes(c.cas), productSlug + ': catalog lists the CAS number of ' + c.name);
        assert(p.identity.toLowerCase().includes(c.name.toLowerCase()), productSlug + ': catalog identity names ' + c.name);
        assert(c.products.indexOf(productSlug) > 0, slug + ' keeps its own first product ahead of ' + productSlug);
        assert(productLinks(render(React.createElement(CompoundPage, { slug }))).includes(productSlug), slug + ' reference page links ' + productSlug);
        assert(own.includes('data-same-compound="' + slug + '"'), productSlug + ' links the other products that list ' + c.name);
        assert(lastmodFor('/compounds/' + slug) >= '2026-12-11', slug + ' page dated for its new product');
        for (const other of c.products.filter(x => x !== productSlug && publication.productSlugs.includes(x) && !productReviewBlocks[x])) {
          assert(render(React.createElement(ProductResearchDetails, { product: at(other) })).includes('href="/product/' + productSlug + '"'), other + ' links ' + productSlug);
          assert(lastmodFor('/product/' + other) >= '2026-12-11', other + ' dated for its new link');
        }
      }
      assert(/href="\/compounds\/[a-z0-9-]+"/.test(own), productSlug + ' links a compound reference');
      assert(lastmodFor('/product/' + productSlug) >= '2026-12-11', productSlug + ' dated');
    }
    assert.deepEqual(referenceListFor(at('zenith-semax-selank-spray')).map(c => c.slug), ['semax', 'selank'], 'ZENITH shows one row per listed compound, in catalog order');
    assert.deepEqual(referenceListFor(at('noctis-blend-spray')), [], 'NOCTIS lists compounds with no reference record, so it shows no partial table');
    const sprays = collectionCompounds(collections.find(c => c.slug === 'research-sprays')).map(c => c.slug);
    assert(sprays.includes('dsip') && sprays.includes('pinealon'), 'the spray collection links the DSIP and Pinealon references');
    for (const route of ['/compounds', '/testing', '/collections/research-sprays']) assert(lastmodFor(route) >= '2026-12-11', route + ' dated');
  }

  for (const x of comparisons) {
    const info = pageInfo('/compare/' + x.slug);
    assert((info.title + ' | Biomod').length <= 60, x.slug + ' title fits');
    assert(sitemap.includes('/compare/' + x.slug), x.slug + ' in the sitemap');
    const html = render(React.createElement(ComparisonPage, { slug: x.slug }));
    assert.equal((html.match(/<h1\b/g) || []).length, 1);
    assert(html.includes('href="/compounds/' + x.a + '"') && html.includes('href="/compounds/' + x.b + '"'), x.slug + ' links both references');
    assert(!/peptide|dos(e|ing)\b|inject|reconstitut/i.test(text(html).replace(disclaimer, '')), x.slug + ' wording');
  }

  const index = render(React.createElement(CompoundIndex));
  assert.equal((index.match(/<h1\b/g) || []).length, 1);
  for (const c of compounds) assert(index.includes('href="/compounds/' + c.slug + '"'), 'index links ' + c.slug);
  for (const x of comparisons) assert(index.includes('href="/compare/' + x.slug + '"'), 'index links ' + x.slug);
  const verify = render(React.createElement(VerifyCoa));
  assert(/<label for="verify-lot">/.test(verify) && /<input[^>]+id="verify-lot"/.test(verify), 'lot field is labelled');
  for (const p of ['/compounds', '/verify']) assert(sitemap.includes(p) && mayIndex(p, new URLSearchParams(), config), p + ' indexed');

  // Product pages lead to their reference, and the footer lists the hub and the lot lookup.
  assert(fs.readFileSync(path.join(root, 'components/store/product-research-details.tsx'), 'utf8').includes("'/compounds/' + compound.slug"));
  // Product pages also lead to every published side-by-side page for their compound, and to no other.
  let comparisonProducts = 0;
  for (const product of products.filter(eligibleDiscovery)) {
    const html = render(React.createElement(ProductResearchDetails, { product }));
    const c = compounds.find(x => x.products.includes(product.slug));
    const expected = c && publishedCompound(c) ? comparisons.filter(x => (x.a === c.slug || x.b === c.slug) && publishedCompound(compounds.find(y => y.slug === x.a)) && publishedCompound(compounds.find(y => y.slug === x.b))).map(x => '/compare/' + x.slug).sort() : [];
    const linked = [...new Set([...html.matchAll(/href="(\/compare\/[^"]+)"/g)].map(m => m[1]))].sort();
    assert.deepEqual(linked, expected, product.slug + ': links exactly its published comparisons');
    if (expected.length) comparisonProducts++;
  }
  assert(comparisonProducts >= 8, 'products in published comparison pairs link them (found ' + comparisonProducts + ')');
  const footer = fs.readFileSync(path.join(root, 'components/store/content.tsx'), 'utf8');
  assert(footer.includes('href="/compounds"') && footer.includes('href="/verify"'));
  console.log(`PASS: ${compounds.length} compound references and ${comparisons.length} comparisons agree with the catalog CAS, fit the result line, are in the sitemap, render one h1 with only published product links, and their FAQPage matches the visible questions; lot lookup and hub indexed`);
})().catch(error => { console.error(error); process.exit(1); });
