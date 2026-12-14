import { products, compound, size, productFormat, type Product } from './catalog';
import { packUnit, supportsPacks } from './packs';

import specificationReviews from './product-specification-review-v1.json';
import { productNameVariants } from './product-names';
import { pressReleases } from './press-releases';
import { collections, publishedCollection } from './collections';
import { compounds, comparisons, compoundTitle, compoundDescription, comparisonTitle, comparisonDescription, publishedCompound, publishedComparison } from './compound-reference';

export const previewOrigin = 'https://trybiomod.com';
export const reviewedOn = '2026-10-08';
// Every title but the home page ends with this short brand suffix, and the whole title stays
// within 60 characters so Google shows it untruncated. The full company name is still the
// WebSite name in structured data, which Google shows as the site name above the result.
export const titleBrand = ' | Biomod';
export const titleLimit = 60;
export const fullTitle = (path: string, title: string) => path === '/' ? title : title + titleBrand;
export const pageRecords: Record<string, { title: string; description: string; eligible: boolean; name?: string }> = {
  '/': { title: 'Buy Research Compounds | Biomod Research Supply Company', description: 'Buy research compounds from Biomod: BPC-157 10mg, MOTS-c, SS-31 and more, with available batch COAs and 1, 3, 5 and 10-packs. Research use only.', eligible: true },
  '/softgels': { title: 'The Original RUO Softgel™ Collection', description: 'BIOMOD RUO softgels: BIONIC, CHISEL, DELTA, ERASER, NEXUS and SCULPTOR. BPC-157 Arginate, KPV, AOD 9604, Pinealon, Epitalon, Tesofensine, Dihexa, J-147 and O-304.', eligible: true },
  '/shop': { title: 'Buy Research Compounds Online', description: 'Buy research compounds for laboratory research: BPC-157, MOTS-c, SS-31, KPV and more. Compare vial sizes, per-mg pack prices and batch documentation.', eligible: true },
  '/about': { title: 'About Biomod and TryBiomod', description: 'TryBiomod.com is the online storefront for Biomod Research Supply Company, a U.S. Marine Corps veteran-owned company with Las Vegas retail roots.', eligible: true },
  '/locations': { title: 'BIOMOD Stores: Las Vegas, St. George, El Paso', description: 'BIOMOD stores in Las Vegas, Nevada, the St. George area in Utah, and El Paso, Texas. Contact the team to confirm visiting details.', eligible: true },
  '/contact': { title: 'Contact BIOMOD: Orders, COAs and Questions', description: 'Contact BIOMOD at contact@trybiomod.com or by form about an order, the COA for the lot on your vial, store visiting details or general questions.', eligible: true },
  '/testing': { title: 'Batch Lab Reports and COAs by Lot', description: 'Search the lot printed on your BIOMOD vial to open its batch record and original lab report: purity, measured content, report date and laboratory.', eligible: true },
  '/quality-standard': { title: 'Reading a COA: Lot, Purity, Assay', description: 'Learn how to match a research compound COA to its product lot, distinguish purity from measured content, and read the laboratory’s methods and limitations.', eligible: true },
  '/choosing-a-research-supplier': { title: 'Choosing a Research Compound Supplier', description: 'Check product identity, supplied lots, original COA results and missing handling documents. Compare research compound pack contents and total order costs.', eligible: true },
  '/research-use-only': { title: 'Research Use Policy', description: 'BIOMOD products are supplied for laboratory research. Review purchasing restrictions and the policy on dosing and medical advice.', eligible: true },
  '/news': { title: 'News and Press Releases', description: 'Press releases and announcements from Biomod Research Supply Company and TryBiomod.com, the online store for research compound vials and batch records.', eligible: true },
  '/faq': { title: 'How to Buy Research Compounds', description: 'How to buy research compounds from Biomod, plus answers about COAs, lot matching, purity versus measured content, pack sizes and U.S. shipping.', eligible: true },
  '/shipping-policy': { title: 'Shipping Policy: U.S. Delivery and Cutoff Times', description: 'BIOMOD ships within the U.S. In-stock weekday orders placed before 2 p.m. Pacific normally process the same business day. Rates show at checkout.', eligible: true },
  '/returns-refunds': { title: 'Returns and Refunds: Damaged or Incorrect Items', description: 'Received a damaged, incorrect or missing item? Contact BIOMOD within 48 hours of delivery with your order number and photos for an order review.', eligible: true },
  '/terms-of-sale': { title: 'Terms of Sale for Research Purchases', description: 'Terms for buying from BIOMOD: buyers age 21 and older purchasing for laboratory research, payment verification, order acceptance and related policies.', eligible: true },
  '/privacy-policy': { title: 'Privacy Policy: How Your Store Data Is Used', description: 'How TryBiomod.com uses your account, order and delivery details, which providers process them, its essential cookies, and card entry on a hosted page.', eligible: true },
  '/multi-pack': { title: 'Build and Save a Pack', description: 'Choose a 1, 3, 5 or 10-product BIOMOD pack. Save a selection and review current prices before adding it to your cart.', eligible: false },
  '/presales': { title: 'Presales', description: 'Current BIOMOD presale availability and release information.', eligible: false },
  '/international-partners': { title: 'Partnership Enquiries', description: 'Contact BIOMOD about research supply requirements and partnership enquiries.', eligible: false },
  // Press releases are ordinary public pages: routed, indexed and listed like the guides.
  ...Object.fromEntries(pressReleases.map(release => ['/news/' + release.slug, { title: release.headline, description: release.summary, eligible: true }])),
  // Compound reference, comparisons and lot lookup: indexed while their products are published.
  '/compounds': { title: 'Compound Reference: CAS and MW', description: 'CAS numbers, molecular formulas, molecular weights and sequences for every Biomod research compound, linked to PubChem and to lab reports by lot.', eligible: true },
  ...Object.fromEntries(compounds.map(c => ['/compounds/' + c.slug, { title: compoundTitle(c), description: compoundDescription(c), eligible: publishedCompound(c) }])),
  ...Object.fromEntries(comparisons.map(x => ['/compare/' + x.slug, { title: comparisonTitle(x), description: comparisonDescription(x), eligible: publishedComparison(x) }])),
  // Collections: indexed while at least two of their products are published.
  '/collections': { title: 'Shop Research Compounds by Area', description: 'Biomod research vials grouped by compound type: growth hormone axis, mitochondrial, neuroscience, melanocortin and more, with lab reports by lot.', eligible: true },
  ...Object.fromEntries(collections.map(c => ['/collections/' + c.slug, { title: c.title, description: c.description, eligible: publishedCollection(c) }])),
  '/verify': { title: 'Verify Your COA by Lot Number', description: 'Enter the lot printed on your Biomod vial to open its batch record and the original laboratory report for that exact lot.', eligible: true },
};
export const productReviewBlocks: Record<string, string> = {
  ...specificationReviews,
  ...Object.fromEntries(products.filter(p => /heat/i.test(p.slug)).map(p => [p.slug, 'Public compound identity must be disclosed accurately before organic product promotion.'])),
  'softgel-methylene-blue-usp': 'Package image states dietary supplement and cognitive support; classification and marketing must be reconciled with the research-only site policy.',
  'softgel-lumen-ghk-cu-ahk-cu-astaxanthin-vitamin-e': 'Astaxanthin specification conflict requires resolution.',
};
type Env = Record<string, string | undefined>;
export function seoConfig(env: Env = {}) {
  let publicOrigin = '';
  try {
    const url = new URL(env.SEO_PUBLIC_ORIGIN || '');
    if (url.protocol === 'https:' && ['trybiomod.com', 'biomodpeptides.com', 'www.biomodpeptides.com'].includes(url.hostname)
      && !url.username && !url.password && !url.port && url.pathname === '/' && !url.search && !url.hash) publicOrigin = url.origin;
  } catch { /* An absent or invalid public origin keeps indexing disabled. */ }
  const launchApproved = env.SEO_PUBLIC_LAUNCH_APPROVED === 'true';
  const enabled = env.SEO_INDEXING_ENABLED === 'true' && launchApproved && Boolean(publicOrigin);
  const approvedProducts = new Set((env.SEO_REVIEWED_PRODUCT_SLUGS || '').split(',').map(s => s.trim()).filter(s => products.some(p => p.slug === s) && !productReviewBlocks[s]));
  return { enabled, publicOrigin, origin: enabled ? publicOrigin : previewOrigin, launchApproved, approvedProducts };
}
export type SEOConfig = ReturnType<typeof seoConfig>;
export const privatePath = (path: string) => /^\/(?:account|admin|api|auth|cart|checkout|login|register|forgot-password|reset-password|payment)(?:\/|$)/.test(path);
// Robots blocks admin and non-page paths only; private store pages stay crawlable so their noindex is read.
export const crawlBlockedPaths = ['/admin', '/api/', '/auth/', '/payment/'];
export function normalizedPath(path: string) { return path === '/' ? '/' : '/' + path.replace(/^\/+|\/+$/g, ''); }
export function productAt(path: string): Product | undefined { return path.startsWith('/product/') ? products.find(p => p.slug === path.slice(9)) : undefined; }
export function canonicalPath(path: string) {
  path = normalizedPath(path);
  if (path === '/about-biomod') return '/about';
  if (path === '/coa' || path.startsWith('/testing/')) return '/testing';
  return path;
}
// Other names shown in a product's meta description: its compound identity and search
// spellings, minus anything that only repeats the product name. "Semax (ACTH 4–10 analog)"
// on the Semax listing contributes just "ACTH 4–10 analog", so the snippet never reads
// "SEMAX 10mg (Semax (ACTH 4–10 analog))" or "SELANK 10mg (Selank)".
export function descriptionAliases(p: Product) {
  const own = [p.name, p.name.replace(/\s+\d+(?:\.\d+)?\s*mg$/i, '')].map(n => n.trim().toLowerCase());
  const names = [compound(p), ...(productNameVariants[p.slug] || [])].map(n => {
    const qualified = n.match(/^(.+?)\s*\(([^()]+)\)$/);
    return qualified && own.includes(qualified[1].trim().toLowerCase()) ? qualified[2].trim() : n.trim();
  });
  return names.filter((n, i) => n && !own.includes(n.toLowerCase()) && names.findIndex(x => x.toLowerCase() === n.toLowerCase()) === i);
}
export function pageInfo(path: string) {
  path = canonicalPath(path);
  if (path === '/admin/login') return { title: 'Administrator Sign In', description: 'Sign in to TryBiomod store administration.', eligible: false };
  if (path === '/admin') return { title: 'TryBiomod Administration', description: 'Secure administrator access to the shared TryBiomod store.', eligible: false };
  const p = productAt(path);
  if (p) {
    const contents = size(p).replace(/\s*\/\s*(?:vial|bottle)/i, '');
    const strength = contents && !p.name.toLowerCase().includes(contents.toLowerCase()) ? ' ' + contents : '';
    const format = productFormat(p);
    // A spray or softgel bottle is named by its format; a lab supply by its own name.
    const name = `${p.name}${strength}${format === 'Vial' ? ' Research Vial' : format === 'Research supply' ? '' : ' ' + format}`;
    const fits = (t: string) => (t + titleBrand).length <= titleLimit;
    // A softgel title reads "Buy CHISEL RUO Softgels, 60 caps": mark, format, then count.
    const softgel = format === 'Softgels', ruo = 'RUO Softgels' + (strength ? ',' + strength : '');
    // Keep "Buy <product> Research Vial | <brand>" within the 60-character title limit;
    // a long product name drops the word Research from the title only.
    const plainTitle = softgel ? `Buy ${p.name} ${ruo}` : fits('Buy ' + name) ? 'Buy ' + name : `Buy ${p.name}${strength} ${format}`;
    // A spray or softgel is sold under a mark (APEX, CHISEL) that says nothing about its
    // contents, so the title also names the listed compound when the title still fits.
    // A longer blend keeps the mark-only title; vials never change. HEAT products are
    // name-only: their compound is never published, so they never get a named title.
    const listed = (format === 'Spray' || softgel) && !/heat/i.test(p.slug) ? (descriptionAliases(p)[0] || '').replace(/\s*\([^()]*\)$/, '') : '';
    const namedTitle = softgel ? `Buy ${p.name} ${listed} ${ruo}` : `Buy ${p.name} ${listed}${strength} ${format}`;
    const title = listed && fits(namedTitle) ? namedTitle : plainTitle;
    if (p.slug === 'bpc-157-10mg') return { title: 'Buy BPC-157 10mg Vials', name,
      description: 'BPC-157 (BPC157) 10 mg single-compound vials from BIOMOD. Compare packs, current pricing, batch records and the Wolverine blend. Research use only.', eligible: !productReviewBlocks[p.slug] };
    const aliases = descriptionAliases(p);
    // Packs are named in the product's own unit (vials or bottles), and only where packs are sold.
    const offer = supportsPacks(p) ? `single ${packUnit(p)}s or 3, 5 and 10-packs, ` : '';
    // An alias written "NAD+ (Nicotinamide Adenine Dinucleotide)" reads "NAD+, Nicotinamide
    // Adenine Dinucleotide" inside the snippet's own parentheses; a qualifier inside a blend
    // ("Oxy (oxytocin)") is dropped there, so the snippet never nests parentheses.
    const flat = aliases.map(n => /^[^()]+\([^()]+\)$/.test(n) ? n.replace(/\s*\(([^()]+)\)$/, ', $1') : n.replace(/\s*\([^()]*\)/g, ''));
    // A lab supply sold one at a time says what it is rather than only what it lacks.
    const what = format === 'Research supply' && !offer ? ' from BIOMOD, a laboratory research supply with ' : ': ' + offer;
    const describe = (names: string[], tail = 'For laboratory research only.') => `Buy ${p.name}${strength}${names.length ? ' (' + names.join(', ') + ')' : ''}${what}batch records and U.S. shipping. ${tail}`;
    // Keep the snippet within 155 characters: shorten the closing line, then drop the alias list.
    const description = [describe(flat), describe(flat, 'Research use only.'), describe([])].find(d => d.length <= 155) || describe([]);
    return { title, name, description, eligible: !productReviewBlocks[p.slug] };
  }
  return pageRecords[path] || { title: privatePath(path) ? 'Customer Services' : 'Page Not Found', description: 'BIOMOD customer services and research products.', eligible: false };
}
export function mayIndex(path: string, query: URLSearchParams, config: SEOConfig) {
  path = normalizedPath(path);
  if (!config.enabled || privatePath(path) || [...query.keys()].some(key => !/^(utm_[a-z_]+|gclid|fbclid|msclkid)$/.test(key)) || path !== canonicalPath(path)) return false;
  const p = productAt(path);
  if (p) return !productReviewBlocks[p.slug] && config.approvedProducts.has(p.slug);
  return Boolean(pageRecords[path]?.eligible);
}
// Search engines should see one host. Public GET/HEAD pages on www or plain http move
// permanently to the canonical https origin. Private paths, API calls and other methods are
// left alone so sessions, webhooks and payment returns keep their original host.
export function canonicalRedirect(url: URL, method: string, config: SEOConfig): string | null {
  if (!config.enabled || !['GET', 'HEAD'].includes(method.toUpperCase())) return null;
  const canonical = new URL(config.publicOrigin);
  if (url.origin === canonical.origin || privatePath(normalizedPath(url.pathname))) return null;
  if (![canonical.hostname, 'www.' + canonical.hostname].includes(url.hostname)) return null;
  return canonical.origin + url.pathname + url.search;
}
// Products whose pages may be indexed: reviewed, approved for this origin and not held.
// Catalog order, which is also the order the shop grid shows them in.
export function indexableProducts(config: SEOConfig) {
  return config.enabled ? products.filter(p => config.approvedProducts.has(p.slug) && !productReviewBlocks[p.slug]) : [];
}
export function sitemapPaths(config: SEOConfig) {
  if (!config.enabled) return [];
  return [...Object.keys(pageRecords).filter(p => pageRecords[p].eligible), ...indexableProducts(config).map(p => '/product/' + p.slug)];
}
export function searchReport(config: SEOConfig) {
  return {
    indexingEnabled: config.enabled,
    canonicalOrigin: config.origin,
    launchApproved: config.launchApproved,
    originConfigured: Boolean(config.publicOrigin),
    reviewedOn,
    sitemapCount: sitemapPaths(config).length,
    productMarkup: 'Reviewed products include factual Product data and live offers when verified. No ratings, medical claims or Merchant feeds are emitted.',
    products: products.map(p => ({ name: p.name, slug: p.slug, eligible: config.approvedProducts.has(p.slug) && !productReviewBlocks[p.slug], reason: productReviewBlocks[p.slug] || (config.approvedProducts.has(p.slug) ? 'Product review recorded; public launch controls still apply.' : 'Product classification, packaging and marketing review not recorded.') })),
  };
}
