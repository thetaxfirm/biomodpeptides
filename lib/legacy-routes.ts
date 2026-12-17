// Exact old URLs observed in the original storefront or indexed search results.
// Keep redirects relevant; unknown content still returns a genuine 404.
export const legacyRoutes: Record<string, string> = {
  // IGNITE renamed so its address no longer says oxytocin (owner, October 29, 2026).
  'product/ignite-pt-141-oxytocin-spray': '/product/ignite-pt-141-oxy-spray',
  // Former Spanish pages verified in public source pages and search records.
  // The current equivalents are English; unknown /es paths remain 404.
  'es': '/',
  'es/product/mots-c-10mg': '/product/mots-c-10mg',
  'es/product/mots-c-40mg': '/product/mots-c-40mg',
  'es/product/ss-31-10mg': '/product/ss-31-10mg',
  'es/coa': '/testing',
  // Further Spanish pages listed by Google for site:biomodpeptides.com (October 29, 2026).
  // Held products and topics BioMod does not carry go to a general page, never a product.
  'es/about-biomod': '/about',
  'es/locations': '/about',
  'es/product/kisspeptin-10mg': '/product/kisspeptin-10mg',
  'es/product/tesamorelin-10mg': '/product/tesamorelin-10mg',
  // GHK-Cu 50mg and ERASER were on hold in October; both sell again, so their old Spanish
  // product pages go to the product itself (December 8, 2026).
  'es/product/ghk-cu-50mg': '/product/ghk-cu-50mg',
  'es/product/softgel-eraser-tesofensine': '/product/softgel-eraser-tesofensine',
  'es/tag/biochemical-sourcing': '/choosing-a-research-supplier',
  'es/tag/biosafety': '/quality-standard',
  'es/tag/desert-biology': '/',
  'es/tag/diagnostic-research': '/',
  'es/tag/enablement': '/choosing-a-research-supplier',
  'es/tag/follistatin': '/',
  'es/tag/glp': '/quality-standard',
  'es/tag/ich-q1': '/quality-standard',
  'es/tag/ipamorelin': '/',
  'es/tag/laboratory-logistics': '/shipping-policy',
  'es/tag/neurodegenerative-research': '/',
  'es/tag/peptide-characterization': '/quality-standard',
  'es/tag/procurement-framework': '/choosing-a-research-supplier',
  'es/tag/researcher-guide': '/choosing-a-research-supplier',
  'es/tag/semaglutide': '/',
  'es/tag/soil-bioassays': '/',
  'es/tag/sonication': '/quality-standard',
  'es/tag/spr-kinetics': '/quality-standard',
  'es/tag/startups': '/choosing-a-research-supplier',
  'es/tag/traceability': '/testing',
  'product-category/research-peptides': '/shop',
  'product-category/softgels': '/softgels',
  'product-category/spray-products': '/collections/research-sprays',
  'product-category/aminos-liquids': '/shop?category=aminos-liquids',
  'my-account': '/account',
  // Old-domain "My Account" page, listed by Bing for "biomod peptides" (November 2-3, 2026) and ending in a 404.
  'signup': '/account',
  // Press releases renamed without the word peptide (owner, October 17, 2026).
  'news/biomod-peptides-online-store-trybiomod': '/news/biomod-online-store-trybiomod',
  'news/guide-to-reading-peptide-coa': '/news/guide-to-reading-coa',
  'peptide-store-las-vegas-near-me-biomod': '/locations',
  'las-vegas-medical-district-lab-supply-sourcing-high-purity-research-peptides': '/quality-standard',
  'research-peptide-supplier-las-vegas-evaluating-analytical-grade-standards': '/quality-standard',
  'las-vegas-research-peptide-warehouse-local-supply-and-analytical-standards': '/quality-standard',
  'peptide-softgels-in-las-vegas-a-laboratory-procurement-guide-2026': '/softgels',
  // Old-domain URLs still listed by Bing (site:biomodpeptides.com, October 14, 2026)
  // that previously ended in a 404 after the domain move.
  'biomod-peptide-quality-standards': '/quality-standard',
  'henderson-lab-supplies-sourcing-high-purity-research-peptides-in-nevada': '/quality-standard',
  'peptide-supplier-with-third-party-testing-2026-analytical-standards': '/testing',
  'alternative-to-gray-market-research-chemicals-verified-standards-for-analytical-labs': '/choosing-a-research-supplier',
  'reliable-peptide-source-in-las-vegas-a-researchers-buying-guide-2026': '/choosing-a-research-supplier',
  'product-tag/blends': '/shop',
  // More old-domain URLs listed by Bing on October 18, 2026 that still ended in a 404.
  // Tag archives point to the live page covering the same topic.
  'tag/scientific-reproducibility': '/quality-standard',
  'tag/reproducibility': '/quality-standard',
  'tag/research-reproducibility': '/quality-standard',
  'tag/spray-formulation': '/shop',
  'tag/longevity-supplement-peptides': '/',
  'longevity-peptide-stack': '/shop',
  // Old-domain URLs listed by Bing on October 23, 2026 that still ended in a 404.
  'research-peptide-storage-and-inventory-management-2026-laboratory-protocol-guide': '/quality-standard',
  'research-peptide-sourcing-for-startups-in-las-vegas-a-2026-procurement-guide': '/choosing-a-research-supplier',
  'comprehensive-checklist-for-vetting-new-lab-peptide-suppliers-in-2026': '/choosing-a-research-supplier',
  'nevada-research-peptides-a-selection-guide': '/choosing-a-research-supplier',
  'research-peptides/blends': '/shop',
  'tag/nevada-research-supply': '/about',
  // Old-domain URLs listed by Bing on October 28, 2026 that still ended in a 404.
  // The first two rank for brand searches ("biomod peptides", "biomod softgels").
  'tag/peptides': '/shop',
  'peptide-softgel-starter-kit-beginners': '/softgels',
  'peptide-softgels-inflammation-joint-pain-research': '/softgels',
  'laboratory-research-supplies-in-north-las-vegas-a-peptide-procurement-guide-2026': '/choosing-a-research-supplier',
  // Old-domain URLs listed by Google for site:biomodpeptides.com on October 29, 2026 that still
  // ended in a 404. Topics BioMod does not carry go to the homepage, never to a product page.
  'best-peptide-softgel-brand-comparison-guide': '/softgels',
  'how-to-use-peptide-softgels-correctly': '/softgels',
  'how-to-choose-a-peptide-vendor-with-batch-specific-coas': '/choosing-a-research-supplier',
  'how-to-choose-a-research-peptide-supplier-with-responsive-support': '/choosing-a-research-supplier',
  'how-to-trial-a-new-research-peptide-vendor-a-protocol-for-laboratory-verification': '/choosing-a-research-supplier',
  'how-to-report-a-problem-with-a-research-peptide-order-professional-protocol-2026': '/contact',
  'tag/adsorption': '/quality-standard',
  'tag/aerosol-characterization': '/quality-standard',
  'tag/budget-management': '/choosing-a-research-supplier',
  'tag/clinical-research': '/',
  'tag/cold-chain-shipping': '/shipping-policy',
  'tag/customer-support': '/contact',
  'tag/dissolution-protocols': '/quality-standard',
  'tag/early-stage-investigator': '/choosing-a-research-supplier',
  'tag/formulation-analysis': '/quality-standard',
  'tag/in-vitro-testing': '/quality-standard',
  'tag/klow-peptide-blend': '/shop',
  'tag/lab-buyer-guide': '/choosing-a-research-supplier',
  'tag/laboratory-receiving': '/shipping-policy',
  'tag/nevada-research-labs': '/about',
  'tag/passive-thermal-packaging': '/shipping-policy',
  'tag/procurement-forecasting': '/choosing-a-research-supplier',
  'tag/proteomics': '/quality-standard',
  'tag/reagent-costs': '/choosing-a-research-supplier',
  'tag/research-downtime': '/choosing-a-research-supplier',
  'tag/research-overhead': '/choosing-a-research-supplier',
  'tag/research-peptide-quality-signs': '/quality-standard',
  'tag/research-planning': '/choosing-a-research-supplier',
  'tag/research-quality': '/quality-standard',
  'tag/retatrutide-protocol-length': '/',
  'tag/terzepatide-softgel-timing': '/',
  'tag/trustworthy-peptide-supplier': '/choosing-a-research-supplier',
  // Old-domain URLs listed by Bing (DuckDuckGo site:biomodpeptides.com, November 10, 2026) that still
  // ended in a 404. Sourcing guides go to the supplier guide, assay and stability references to the
  // COA standard, price and stock lists to the shop; a health-topic post goes to the homepage.
  'research-peptides-and-laboratory-supply-delivery-in-las-vegas': '/choosing-a-research-supplier',
  'us-made-peptides-in-las-vegas-a-researchers-procurement-guide-2026': '/choosing-a-research-supplier',
  'buying-research-peptides-in-las-vegas-an-analytical-procurement-guide-2026': '/choosing-a-research-supplier',
  'southern-nevada-research-peptide-supplier-laboratory-standards-procurement': '/choosing-a-research-supplier',
  'selecting-a-qualified-research-peptide-supplier-in-las-vegas-2026': '/choosing-a-research-supplier',
  'local-peptide-company-las-vegas-analytical-grade-supply-for-research-laboratories': '/about',
  'tag/las-vegas-peptides': '/about',
  'laboratory-peptide-supply-a-resource-guide-for-analytical-research-standards': '/quality-standard',
  'peptide-stability-in-different-buffers-a-reference-for-analytical-research': '/quality-standard',
  'peptides-for-binding-affinity-assays-an-analytical-reference-guide-2026': '/quality-standard',
  'selecting-peptides-for-assay-development-a-technical-guide-for-researchers': '/quality-standard',
  'lab-reagents-delivery-in-las-vegas-high-purity-peptide-procurement-2026': '/shipping-policy',
  'in-stock-research-peptides-in-las-vegas-analytical-grade-laboratory-reagents': '/shop',
  'las-vegas-research-peptide-price-list-analytical-procurement-guide-2026': '/shop',
  'research-peptides/all-research-peptides': '/shop',
  'klow-blend-peptides-for-las-vegas-research-labs': '/shop',
  'las-vegas-guide-to-glow-peptides-for-research': '/shop',
  'peptide-health-optimization-beginners': '/',
  // Old-domain URLs listed by Bing (DuckDuckGo site:biomodpeptides.com, November 11, 2026) that still
  // ended in a 404. tag/softgels ranks for "biomod softgels". Topic tags without a matching live page
  // go to the homepage, never to a product.
  'tag/softgels': '/softgels',
  'es/tag/pharmaceutical-softgel-process': '/softgels',
  'tag/bpc-157-peptide-chemistry': '/compounds/bpc-157',
  'tag/ghrh': '/compounds',
  'es/tag/cjc-1295-research-peptide-purity': '/quality-standard',
  'optimizing-peptide-lab-workflows-2026-technical-guide': '/quality-standard',
  'peptide-modifications-for-research-analytical-guide-2026': '/quality-standard',
  'high-purity-research-peptides-standards-for-analytical-verification-in-2026': '/testing',
  'tag/sbir-sttr': '/choosing-a-research-supplier',
  'become-the-go-to-peptide-expert-a-technical-guide': '/choosing-a-research-supplier',
  'es/tag/cysteine': '/',
  'es/tag/mvl': '/',
  'es/tag/neuroprotection': '/',
  'es/tag/peptide-delivery-methods': '/',
  // Old-domain URLs listed by Bing (DuckDuckGo site:biomodpeptides.com, November 20, 2026) that still
  // ended in a 404. Reference and trend posts go to the compound reference, sourcing guides to the
  // supplier guide, testing topics to batch documents. Topics BioMod does not carry go to the homepage.
  'tag/peptide-basics-explained': '/compounds',
  'using-sterile-peptides-in-research-lab-standards-guide': '/quality-standard',
  'novel-peptide-applications-in-preclinical-research-2026-analytical-trends': '/compounds',
  'las-vegas-life-sciences-supplier-a-reference-for-research-peptide-procurement': '/choosing-a-research-supplier',
  'research-peptides-henderson-a-procurement-guide-for-laboratory-chemicals': '/choosing-a-research-supplier',
  'microbiology-research-peptide-reagents-in-las-vegas': '/shop',
  'research-peptide-stability-testing-methods-a-protocol-for-analytical-integrity': '/testing',
  'es/tag/peptide-synergy': '/',
  'es/tag/synthetic-peptides': '/shop',
  'es/tag/pilot-study': '/',
  'es/tag/buffer-conditions': '/quality-standard',
  'es/tag/nrs-332': '/about',
  'es/tag/glp-1-peptide-women': '/',
  'es/tag/laboratory-analysis': '/testing',
  'es/tag/chemical-analysis': '/testing',
  // The TB-500 guide goes to the shop, not a product: TB-500 is on a publication hold.
  'neuroscience-peptide-procurement-guide-2026': '/collections/neuroscience-research',
  'avoiding-hidden-costs-in-peptide-sourcing-a-research-lab-buying-guide': '/choosing-a-research-supplier',
  'peptide-standards-procurement-guide-for-nevada-labs': '/choosing-a-research-supplier',
  'tb-500-for-research-labs-in-las-vegas-a-procurement-and-purity-guide': '/shop',
  'tag/peptide-research-guide': '/choosing-a-research-supplier',
  // Old-domain URLs still forwarded here on November 21, 2026 that ended in a 404. tag/lab-supply is
  // listed by Bing for "biomod research supply company". The former store's sitemap index, feed and
  // news category are addresses crawlers already know; they now reach the live sitemap and news page.
  'tag/lab-supply': '/about',
  'category/news': '/news',
  'feed': '/news',
  'sitemap_index.xml': '/sitemap.xml',
  'wp-sitemap.xml': '/sitemap.xml',
  // Old-domain tag archives Bing listed (November 20-23, 2026) that still ended in a 404. Sourcing
  // topics go to the supplier guide, storage to the COA standard, reference topics to the compound
  // reference. tag/tb500 goes to the shop, not a product: TB-500 is on a publication hold. Protocol
  // topics BioMod does not publish go to the homepage.
  'tag/peptide-selection': '/choosing-a-research-supplier',
  'tag/peptide-storage': '/quality-standard',
  'tag/tb500': '/shop',
  'tag/peptide-inflammation-protocol': '/',
  'tag/budget-approval': '/choosing-a-research-supplier',
  'es/tag/biochemistry': '/compounds',
  'es/tag/peptide-protocol-men': '/',
  'es/tag/supplier-backorder': '/choosing-a-research-supplier',
  'es/tag/supplier-verification': '/choosing-a-research-supplier',
  'es/tag/mitochondrial-targeted-peptide': '/compounds',
  // Old-domain URLs Bing listed on December 1, 2026 (Yahoo site:biomodpeptides.com, which reads Bing's
  // index) that still ended in a 404. Sourcing guides go to the supplier guide, lab method posts to
  // the COA standard, purity and COA posts to batch documents and the COA guide, softgel posts to the
  // softgel page, compound posts to that compound's reference. Topics BioMod does not carry go to the
  // homepage, never to a product.
  '2026-lab-supply-checklist-for-las-vegas-biotech-startups': '/choosing-a-research-supplier',
  'creating-a-resilient-lab-supply-strategy-for-peptide-research-in-2026': '/choosing-a-research-supplier',
  'las-vegas-scientific-supply-company-sourcing-high-purity-research-reagents': '/about',
  'creating-stable-peptide-stock-solutions-a-laboratory-protocol-for-research-integrity': '/quality-standard',
  'preparing-serial-dilutions-of-peptides-a-protocol-for-analytical-precision': '/quality-standard',
  'essential-lab-setup-checklist-for-peptide-research-2026-analytical-standards': '/quality-standard',
  'lab-safety-guidelines-for-handling-research-peptides-the-2026-researchers-checklist': '/quality-standard',
  'how-to-verify-peptide-certificates-of-analysis-a-protocol-for-research-integrity': '/news/guide-to-reading-coa',
  'peptide-purity-via-mass-spectrometry-2026-guide': '/testing',
  'dsip-peptide-vendor-las-vegas-research-buyers-guide': '/compounds/dsip',
  'epithalon-peptide-telomerase-longevity-research-guide': '/compounds/epitalon',
  'peptide-softgels-vs-powder-for-research-a-comparative-laboratory-analysis': '/softgels',
  'the-advantages-of-peptide-softgels-in-research-analytical-precision-and-stability': '/softgels',
  'research-peptides/series-d': '/shop',
  'tag/klow-peptide-softgel': '/shop',
  'tag/peptide-blend-for-skin-and-gut-research': '/shop',
  'tag/peptide-softgel-formulation': '/softgels',
  'tag/peptide-softgel-timing': '/softgels',
  'tag/softgel-vs-powder-peptides': '/softgels',
  'tag/lab-supplier': '/choosing-a-research-supplier',
  'tag/supplier-management': '/choosing-a-research-supplier',
  'tag/nevada-lab-suppliers': '/about',
  'tag/nevada-science': '/about',
  'es/peptide-store-las-vegas-near-me-biomod': '/locations',
  'es/tag/assay-development': '/quality-standard',
  'es/tag/experimental-drift': '/quality-standard',
  'es/tag/peptide-storage-conditions': '/quality-standard',
  'es/tag/serial-dilution': '/quality-standard',
  'es/tag/cold-chain-protocol': '/shipping-policy',
  'es/tag/neuroscience': '/collections/neuroscience-research',
  'es/tag/research-guide': '/choosing-a-research-supplier',
  'es/tag/unregulated-peptides': '/choosing-a-research-supplier',
  'es/tag/lipolysis': '/',
  'es/tag/terzepatide': '/',
  // Old-domain URLs Bing listed on December 7, 2026 (Yahoo site:biomodpeptides.com) that still ended in
  // a 404. Spanish shop and softgel pages go to their English equivalents, the chromatography tag to
  // batch documents, lab topics to the COA standard, Las Vegas store tags to the store or about page.
  'es/shop': '/shop',
  'es/product-category/research-peptides': '/shop',
  'es/softgels': '/softgels',
  'es/peptide-softgels-las-vegas-biomod-storefront': '/softgels',
  'research-grade-peptide-standards-quality-purity': '/quality-standard',
  'es/research-peptide-supplier-las-vegas-analytical-standards-procurement': '/choosing-a-research-supplier',
  'es/tag/chromatography': '/testing',
  'es/tag/peptide-lab': '/quality-standard',
  'es/tag/research-peptides-las-vegas-nevada': '/about',
  'es/tag/las-vegas-peptide-dispensary': '/locations',
  'es/tag/laboratory-supplies': '/about',
  // Old-domain tag page still ranking on Bing for "trybiomod MOTS-C" (DuckDuckGo, December 17, 2026):
  // biomodpeptides.com/tag/mots-c/ forwarded here and ended in a 404. It goes to the compound reference.
  'tag/mots-c': '/compounds/mots-c',
};

// Addresses the catch-all page answers with a permanent redirect: the table above, and the two
// renamed pages it redirects itself (/about-biomod to /about, /coa to /testing).
// A redirect must not carry a noindex header. Google files such an address under "Excluded by
// noindex" instead of following it, so nothing the old address earned reaches the new page.
export const movedPermanently = (pathname: string) => {
  const route = pathname.replace(/^\/+|\/+$/g, '');
  return Object.hasOwn(legacyRoutes, route) || route === 'about-biomod' || route === 'coa';
};
