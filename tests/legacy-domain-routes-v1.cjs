/* Old-domain URLs Bing still lists must land on a real page in one app redirect, not a 404.
   Exercises the real catch-all handlers and Next redirects. No network or live data. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const transpile = file => ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
require.extensions['.ts'] = (m, file) => m._compile(transpile(file), file);
const { legacyRoutes } = require('../lib/legacy-routes.ts');
const { seoConfig, mayIndex, sitemapPaths } = require('../lib/seo-policy.ts');
const release = require('../lib/seo-publication-v1.json');
const config = seoConfig({ SEO_PUBLIC_ORIGIN: release.origin, SEO_PUBLIC_LAUNCH_APPROVED: 'true', SEO_INDEXING_ENABLED: 'true', SEO_REVIEWED_PRODUCT_SLUGS: release.productSlugs.join(',') });

const filename = path.join(root, 'app/[...path]/page.tsx');
const loaded = new Module(filename, module);
loaded.filename = filename;
loaded.paths = Module._nodeModulePaths(root);
const originalRequire = loaded.require.bind(loaded);
loaded.require = id => {
  if (id === 'next/headers') return { cookies: async () => { throw new Error('Public aliases must not read identity cookies'); } };
  if (id === '@/lib/auth') return { customer: async () => { throw new Error('Public aliases must not read identity'); }, staffRole: async () => null };
  if (id === '@/lib/public-catalog') return { publicCatalog: async () => ({ verified: false, products: [] }) };
  if (id === '@/components/store/experience') return { Experience: () => null };
  if (id === '@/lib/seo') return { requestSEO: async () => config, routeMetadata: route => ({ route }), routeStructuredData: async () => null, jsonLd: JSON.stringify };
  if (id.startsWith('@/lib/')) return originalRequire(path.join(root, id.slice(2)) + '.ts');
  return originalRequire(id);
};
loaded._compile(transpile(filename), filename);
const { default: Page, generateMetadata } = loaded.exports;
const props = url => ({ params: Promise.resolve({ path: url.split('/').filter(Boolean) }), searchParams: Promise.resolve({}) });

// Each URL was listed by Bing for site:biomodpeptides.com on October 14, 2026 and ended in a 404.
const mappings = {
  '/product-category/spray-products': '/collections/research-sprays',
  '/biomod-peptide-quality-standards': '/quality-standard',
  '/henderson-lab-supplies-sourcing-high-purity-research-peptides-in-nevada': '/quality-standard',
  '/peptide-supplier-with-third-party-testing-2026-analytical-standards': '/testing',
  '/alternative-to-gray-market-research-chemicals-verified-standards-for-analytical-labs': '/choosing-a-research-supplier',
  '/reliable-peptide-source-in-las-vegas-a-researchers-buying-guide-2026': '/choosing-a-research-supplier',
  '/product-tag/blends': '/shop',
  // Listed by Bing on October 18, 2026 and still ending in a 404.
  '/tag/scientific-reproducibility': '/quality-standard',
  '/tag/reproducibility': '/quality-standard',
  '/tag/research-reproducibility': '/quality-standard',
  '/tag/spray-formulation': '/shop',
  '/tag/longevity-supplement-peptides': '/',
  '/longevity-peptide-stack': '/shop',
  // Listed by Bing on October 23, 2026 and still ending in a 404.
  '/research-peptide-storage-and-inventory-management-2026-laboratory-protocol-guide': '/quality-standard',
  '/research-peptide-sourcing-for-startups-in-las-vegas-a-2026-procurement-guide': '/choosing-a-research-supplier',
  '/comprehensive-checklist-for-vetting-new-lab-peptide-suppliers-in-2026': '/choosing-a-research-supplier',
  '/nevada-research-peptides-a-selection-guide': '/choosing-a-research-supplier',
  '/research-peptides/blends': '/shop',
  '/tag/nevada-research-supply': '/about',
  // Listed by Bing on October 28, 2026 and still ending in a 404.
  '/tag/peptides': '/shop',
  '/peptide-softgel-starter-kit-beginners': '/softgels',
  '/peptide-softgels-inflammation-joint-pain-research': '/softgels',
  '/laboratory-research-supplies-in-north-las-vegas-a-peptide-procurement-guide-2026': '/choosing-a-research-supplier',
  // Listed by Google for site:biomodpeptides.com on October 29, 2026 and ending in a 404.
  '/best-peptide-softgel-brand-comparison-guide': '/softgels',
  '/how-to-use-peptide-softgels-correctly': '/softgels',
  '/how-to-choose-a-peptide-vendor-with-batch-specific-coas': '/choosing-a-research-supplier',
  '/how-to-choose-a-research-peptide-supplier-with-responsive-support': '/choosing-a-research-supplier',
  '/how-to-trial-a-new-research-peptide-vendor-a-protocol-for-laboratory-verification': '/choosing-a-research-supplier',
  '/how-to-report-a-problem-with-a-research-peptide-order-professional-protocol-2026': '/contact',
  '/tag/adsorption': '/quality-standard',
  '/tag/aerosol-characterization': '/quality-standard',
  '/tag/budget-management': '/choosing-a-research-supplier',
  '/tag/clinical-research': '/',
  '/tag/cold-chain-shipping': '/shipping-policy',
  '/tag/customer-support': '/contact',
  '/tag/dissolution-protocols': '/quality-standard',
  '/tag/early-stage-investigator': '/choosing-a-research-supplier',
  '/tag/formulation-analysis': '/quality-standard',
  '/tag/in-vitro-testing': '/quality-standard',
  '/tag/klow-peptide-blend': '/shop',
  '/tag/lab-buyer-guide': '/choosing-a-research-supplier',
  '/tag/laboratory-receiving': '/shipping-policy',
  '/tag/nevada-research-labs': '/about',
  '/tag/passive-thermal-packaging': '/shipping-policy',
  '/tag/procurement-forecasting': '/choosing-a-research-supplier',
  '/tag/proteomics': '/quality-standard',
  '/tag/reagent-costs': '/choosing-a-research-supplier',
  '/tag/research-downtime': '/choosing-a-research-supplier',
  '/tag/research-overhead': '/choosing-a-research-supplier',
  '/tag/research-peptide-quality-signs': '/quality-standard',
  '/tag/research-planning': '/choosing-a-research-supplier',
  '/tag/research-quality': '/quality-standard',
  '/tag/retatrutide-protocol-length': '/',
  '/tag/terzepatide-softgel-timing': '/',
  '/tag/trustworthy-peptide-supplier': '/choosing-a-research-supplier',
  // Listed by Bing (via DuckDuckGo) on November 10, 2026 and still ending in a 404.
  '/research-peptides-and-laboratory-supply-delivery-in-las-vegas': '/choosing-a-research-supplier',
  '/us-made-peptides-in-las-vegas-a-researchers-procurement-guide-2026': '/choosing-a-research-supplier',
  '/buying-research-peptides-in-las-vegas-an-analytical-procurement-guide-2026': '/choosing-a-research-supplier',
  '/southern-nevada-research-peptide-supplier-laboratory-standards-procurement': '/choosing-a-research-supplier',
  '/selecting-a-qualified-research-peptide-supplier-in-las-vegas-2026': '/choosing-a-research-supplier',
  '/local-peptide-company-las-vegas-analytical-grade-supply-for-research-laboratories': '/about',
  '/tag/las-vegas-peptides': '/about',
  '/laboratory-peptide-supply-a-resource-guide-for-analytical-research-standards': '/quality-standard',
  '/peptide-stability-in-different-buffers-a-reference-for-analytical-research': '/quality-standard',
  '/peptides-for-binding-affinity-assays-an-analytical-reference-guide-2026': '/quality-standard',
  '/selecting-peptides-for-assay-development-a-technical-guide-for-researchers': '/quality-standard',
  '/lab-reagents-delivery-in-las-vegas-high-purity-peptide-procurement-2026': '/shipping-policy',
  '/in-stock-research-peptides-in-las-vegas-analytical-grade-laboratory-reagents': '/shop',
  '/las-vegas-research-peptide-price-list-analytical-procurement-guide-2026': '/shop',
  '/research-peptides/all-research-peptides': '/shop',
  '/klow-blend-peptides-for-las-vegas-research-labs': '/shop',
  '/las-vegas-guide-to-glow-peptides-for-research': '/shop',
  '/peptide-health-optimization-beginners': '/',
  // Listed by Bing (via DuckDuckGo) on November 11, 2026 and still ending in a 404.
  '/tag/softgels': '/softgels',
  '/es/tag/pharmaceutical-softgel-process': '/softgels',
  '/tag/bpc-157-peptide-chemistry': '/compounds/bpc-157',
  '/tag/ghrh': '/compounds',
  '/es/tag/cjc-1295-research-peptide-purity': '/quality-standard',
  '/optimizing-peptide-lab-workflows-2026-technical-guide': '/quality-standard',
  '/peptide-modifications-for-research-analytical-guide-2026': '/quality-standard',
  '/high-purity-research-peptides-standards-for-analytical-verification-in-2026': '/testing',
  '/tag/sbir-sttr': '/choosing-a-research-supplier',
  '/become-the-go-to-peptide-expert-a-technical-guide': '/choosing-a-research-supplier',
  '/es/tag/cysteine': '/',
  '/es/tag/mvl': '/',
  '/es/tag/neuroprotection': '/',
  '/es/tag/peptide-delivery-methods': '/',
  // Listed by Bing (via DuckDuckGo) on November 20, 2026 and still ending in a 404.
  '/tag/peptide-basics-explained': '/compounds',
  '/using-sterile-peptides-in-research-lab-standards-guide': '/quality-standard',
  '/novel-peptide-applications-in-preclinical-research-2026-analytical-trends': '/compounds',
  '/las-vegas-life-sciences-supplier-a-reference-for-research-peptide-procurement': '/choosing-a-research-supplier',
  '/research-peptides-henderson-a-procurement-guide-for-laboratory-chemicals': '/choosing-a-research-supplier',
  '/microbiology-research-peptide-reagents-in-las-vegas': '/shop',
  '/research-peptide-stability-testing-methods-a-protocol-for-analytical-integrity': '/testing',
  '/es/tag/peptide-synergy': '/',
  '/es/tag/synthetic-peptides': '/shop',
  '/es/tag/pilot-study': '/',
  '/es/tag/buffer-conditions': '/quality-standard',
  '/es/tag/nrs-332': '/about',
  '/es/tag/glp-1-peptide-women': '/',
  '/es/tag/laboratory-analysis': '/testing',
  '/es/tag/chemical-analysis': '/testing',
  '/neuroscience-peptide-procurement-guide-2026': '/collections/neuroscience-research',
  '/avoiding-hidden-costs-in-peptide-sourcing-a-research-lab-buying-guide': '/choosing-a-research-supplier',
  '/peptide-standards-procurement-guide-for-nevada-labs': '/choosing-a-research-supplier',
  '/tb-500-for-research-labs-in-las-vegas-a-procurement-and-purity-guide': '/shop',
  '/tag/peptide-research-guide': '/choosing-a-research-supplier',
  // Old tag archives listed by Bing (November 20-23, 2026) and still ending in a 404 on November 23.
  '/tag/peptide-selection': '/choosing-a-research-supplier',
  '/tag/peptide-storage': '/quality-standard',
  '/tag/tb500': '/shop',
  '/tag/peptide-inflammation-protocol': '/',
  '/tag/budget-approval': '/choosing-a-research-supplier',
  '/es/tag/biochemistry': '/compounds',
  '/es/tag/peptide-protocol-men': '/',
  '/es/tag/supplier-backorder': '/choosing-a-research-supplier',
  '/es/tag/supplier-verification': '/choosing-a-research-supplier',
  '/es/tag/mitochondrial-targeted-peptide': '/compounds',
  // Forwarded from the old domain on November 21, 2026 and still ending in a 404.
  // tag/lab-supply is listed by Bing for "biomod research supply company".
  '/tag/lab-supply': '/about',
  '/category/news': '/news',
  '/feed': '/news',
  // Listed by Bing (via Yahoo) on December 1, 2026 and still ending in a 404.
  '/2026-lab-supply-checklist-for-las-vegas-biotech-startups': '/choosing-a-research-supplier',
  '/creating-a-resilient-lab-supply-strategy-for-peptide-research-in-2026': '/choosing-a-research-supplier',
  '/las-vegas-scientific-supply-company-sourcing-high-purity-research-reagents': '/about',
  '/creating-stable-peptide-stock-solutions-a-laboratory-protocol-for-research-integrity': '/quality-standard',
  '/preparing-serial-dilutions-of-peptides-a-protocol-for-analytical-precision': '/quality-standard',
  '/essential-lab-setup-checklist-for-peptide-research-2026-analytical-standards': '/quality-standard',
  '/lab-safety-guidelines-for-handling-research-peptides-the-2026-researchers-checklist': '/quality-standard',
  '/how-to-verify-peptide-certificates-of-analysis-a-protocol-for-research-integrity': '/news/guide-to-reading-coa',
  '/peptide-purity-via-mass-spectrometry-2026-guide': '/testing',
  '/dsip-peptide-vendor-las-vegas-research-buyers-guide': '/compounds/dsip',
  '/epithalon-peptide-telomerase-longevity-research-guide': '/compounds/epitalon',
  '/peptide-softgels-vs-powder-for-research-a-comparative-laboratory-analysis': '/softgels',
  '/the-advantages-of-peptide-softgels-in-research-analytical-precision-and-stability': '/softgels',
  '/research-peptides/series-d': '/shop',
  '/tag/klow-peptide-softgel': '/shop',
  '/tag/peptide-blend-for-skin-and-gut-research': '/shop',
  '/tag/peptide-softgel-formulation': '/softgels',
  '/tag/peptide-softgel-timing': '/softgels',
  '/tag/softgel-vs-powder-peptides': '/softgels',
  '/tag/lab-supplier': '/choosing-a-research-supplier',
  '/tag/supplier-management': '/choosing-a-research-supplier',
  '/tag/nevada-lab-suppliers': '/about',
  '/tag/nevada-science': '/about',
  '/es/peptide-store-las-vegas-near-me-biomod': '/locations',
  '/es/tag/assay-development': '/quality-standard',
  '/es/tag/experimental-drift': '/quality-standard',
  '/es/tag/peptide-storage-conditions': '/quality-standard',
  '/es/tag/serial-dilution': '/quality-standard',
  '/es/tag/cold-chain-protocol': '/shipping-policy',
  '/es/tag/neuroscience': '/collections/neuroscience-research',
  '/es/tag/research-guide': '/choosing-a-research-supplier',
  '/es/tag/unregulated-peptides': '/choosing-a-research-supplier',
  '/es/tag/lipolysis': '/',
  '/es/tag/terzepatide': '/',
  // Listed by Bing (via Yahoo) on December 7, 2026 and still ending in a 404.
  '/es/shop': '/shop',
  '/es/product-category/research-peptides': '/shop',
  '/es/softgels': '/softgels',
  '/es/peptide-softgels-las-vegas-biomod-storefront': '/softgels',
  '/research-grade-peptide-standards-quality-purity': '/quality-standard',
  '/es/research-peptide-supplier-las-vegas-analytical-standards-procurement': '/choosing-a-research-supplier',
  '/es/tag/chromatography': '/testing',
  '/es/tag/peptide-lab': '/quality-standard',
  '/es/tag/research-peptides-las-vegas-nevada': '/about',
  '/es/tag/las-vegas-peptide-dispensary': '/locations',
  '/es/tag/laboratory-supplies': '/about',
  // Listed by Bing for "trybiomod MOTS-C" on December 17, 2026 and still ending in a 404.
  '/tag/mots-c': '/compounds/mots-c',
};

(async () => {
  const sitemap = sitemapPaths(config);
  // An old product address whose product sells again must land on that product, not on a list page.
  // Held products are absent from the sitemap, so they keep their general destination.
  for (const [key, destination] of Object.entries(legacyRoutes)) {
    const match = key.match(/^(?:es\/)?product\/([^/]+)$/);
    if (!match || !sitemap.includes('/product/' + match[1])) continue;
    assert.equal(destination, '/product/' + match[1], '/' + key + ' must go to its own live product page');
    for (const handler of [generateMetadata, Page]) {
      await assert.rejects(handler(props('/' + key)), error => error.digest === `NEXT_REDIRECT;replace;/product/${match[1]};308;`, '/' + key + ' must permanently redirect to its product');
    }
  }
  for (const slug of ['ghk-cu-50mg', 'softgel-eraser-tesofensine']) assert.equal(legacyRoutes['es/product/' + slug], '/product/' + slug, slug + ' sells again');
  for (const [source, destination] of Object.entries(mappings)) {
    assert.equal(legacyRoutes[source.slice(1)], destination);
    assert(!legacyRoutes[destination.slice(1)], destination + ' must not chain into another alias');
    assert(sitemap.includes(destination), destination + ' must be an indexable sitemap page');
    assert(mayIndex(destination, new URLSearchParams(), config), destination + ' must stay indexable');
    assert(!sitemap.includes(source), source + ' must not enter the sitemap');
    for (const form of [source, source + '/']) for (const handler of [generateMetadata, Page]) {
      await assert.rejects(handler(props(form)), error => error.digest === `NEXT_REDIRECT;replace;${destination};308;`, form + ' must permanently redirect');
    }
  }
  // A renamed product: the old address redirects to the new one (owner, October 29, 2026).
  // The owner approved IGNITE for indexing on November 14, 2026, so only the new address is listed.
  {
    const source = '/product/ignite-pt-141-oxytocin-spray', destination = '/product/ignite-pt-141-oxy-spray';
    assert.equal(legacyRoutes[source.slice(1)], destination);
    assert(!sitemap.includes(source) && sitemap.includes(destination), 'Only the current IGNITE address is in the sitemap');
    for (const form of [source, source + '/']) for (const handler of [generateMetadata, Page]) {
      await assert.rejects(handler(props(form)), error => error.digest === `NEXT_REDIRECT;replace;${destination};308;`, form + ' must permanently redirect');
    }
  }
  // Old account pages land on the live account page, which stays private and out of the sitemap.
  for (const [source, destination] of [['/my-account', '/account'], ['/signup', '/account']]) {
    assert.equal(legacyRoutes[source.slice(1)], destination);
    assert(!sitemap.includes(source) && !sitemap.includes(destination), source + ' and its destination stay out of the sitemap');
    for (const form of [source, source + '/']) for (const handler of [generateMetadata, Page]) {
      await assert.rejects(handler(props(form)), error => error.digest === `NEXT_REDIRECT;replace;${destination};308;`, form + ' must permanently redirect');
    }
  }
  // The former store's sitemap addresses reach the live sitemap, which is a file, not a sitemap page.
  for (const source of ['/sitemap_index.xml', '/wp-sitemap.xml']) {
    assert.equal(legacyRoutes[source.slice(1)], '/sitemap.xml');
    assert(!sitemap.includes(source), source + ' must not enter the sitemap');
    for (const form of [source, source + '/']) for (const handler of [generateMetadata, Page]) {
      await assert.rejects(handler(props(form)), error => error.digest === 'NEXT_REDIRECT;replace;/sitemap.xml;308;', form + ' must permanently redirect');
    }
  }
  for (const unknown of ['/research-peptides/series-d/extra', '/research-peptides/series', '/tag/lab-supplier/extra', '/tag/nevada', '/es/tag/neuroscience/extra', '/es/tag/lipo', '/dsip-peptide-vendor', '/tag/tb500/extra', '/tag/tb-500', '/tag/peptide', '/tag/budget', '/es/tag/supplier', '/es/tag/biochemistry/extra', '/tag/lab-supply/extra', '/tag/lab', '/category/news/extra', '/category', '/feed/extra', '/sitemap_index', '/post-sitemap.xml', '/product-tag/not-a-tag', '/product-tag/blends/extra', '/tag/not-a-tag', '/tag/reproducibility/extra', '/research-peptides', '/research-peptides/not-a-category', '/tag/nevada-research-supply/extra', '/tag/peptides/extra', '/peptide-softgel-starter-kit', '/signup/extra', '/sign-up', '/research-peptides/all-research-peptides/extra', '/tag/las-vegas-peptides/extra', '/tag/softgels/extra', '/es/tag/not-a-tag', '/es/tag/nrs-332/extra', '/tag/peptide-basics', '/microbiology-research-peptide-reagents', '/es/shop/extra', '/es/softgels/extra', '/es/tag/chromatography/extra', '/es/tag/laboratory', '/research-grade-peptide-standards']) {
    for (const handler of [generateMetadata, Page]) {
      await assert.rejects(handler(props(unknown)), error => error.digest === 'NEXT_HTTP_ERROR_FALLBACK;404', unknown + ' must remain a genuine 404');
    }
  }
  console.log('PASS: Bing-listed old-domain URLs permanently redirect to indexable pages, no chains, unknown paths still 404');
})().catch(error => { console.error(error); process.exitCode = 1; });
