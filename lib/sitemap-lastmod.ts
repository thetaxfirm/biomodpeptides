// Sitemap <lastmod> dates. Bing uses lastmod to decide what to recrawl, and both Bing
// and Google ignore it once it proves unreliable, so each date must be the day that
// page's visible content last changed in a release. Bump the entry in the same commit
// that changes a page; never set every page to today by default.
import { pressReleases } from './press-releases';

// The sitewide footer last changed on November 2, 2026: f2dd1c6 added "Verify a COA by lot" and
// "Compound reference" and 3e4b3f2 added "Shop by research area" to the footer on every page
// (both also link each product page to its compound reference and collections). Before that,
// d52581c (October 23) renamed the softgel marks in the footer trademark line, 710dc82 added
// that line on October 20 and 92d01ce changed the header on October 17. A sitewide change dates
// every page, so no entry below can be older than this (lastmodFor takes the later of the two).
// November 15, 2026: the owner restored "peptide" wording. Titles, descriptions and headings changed on
// the home page, shop, guides, FAQ, collections, compound reference and every peptide vial page.
// November 24, 2026: c3bde91 moved the "Sprays" header item and the "Spray products" footer link
// on every page from a shop filter to /collections/research-sprays. The pages had also changed
// between those dates without a new date here: spray and softgel headings (69fc7cc, November 16),
// the compound reference product lists (ef23210 and 615b6a1, November 17 and 18), the spray,
// softgel and lab-supply list on the shop, the guides and every vial page (3a22a06, November 23)
// and seven spray titles (6662f66, November 24).
// November 26, 2026: the owner had "peptide" removed again (credit card processing risk). Titles,
// descriptions, headings and the "Browse all research compounds" link changed on every page.
// December 8, 2026: every page title (except the home page) changed: the brand suffix is now
// " | Biomod" so titles fit 60 characters; legal, contact, location and batch pages, softgels
// and two sprays also got new titles or descriptions (claude/ctr-titles-v1).
export const siteLastmod = '2026-12-08';
// October 17: da848db added free USPS Priority Mail at $250 and the 2 p.m. Pacific same-day
// wording to every product page; 589ae41 moved the product images to WebP.
// The same day the store was renamed Biomod Research Supply Company, changing every page's title.
// October 19: every product page's Description tab gained the listing, batch-record and pack
// paragraphs from lib/product-description.ts (also in the Product structured data).
export const productLastmod = '2026-10-19';
export const pageLastmod: Record<string, string> = {
  // November 24: link to the canonical spray collection from the home and softgel pages.
  '/': '2026-11-24',
  '/locations': '2026-11-24',
  // fb54b09: batch status wording on shop cards, the FAQ, batch library and COA guide.
  // (/testing shared this October 13 date until its November 29 entry below.)
  '/shop': '2026-10-13',
  // 9595696 (October 14): separate-checkout preorder wording; 1ef1cb4 added the vial lot field.
  '/shipping-policy': '2026-10-14',
  '/contact': '2026-10-14',
  // 628f8c0 (October 16): these four pages now end with the research vial index.
  // October 26: official-store and current-price source answers added to the visible FAQ.
  '/about': '2026-10-16',
  // November 26: the COA guide, the supplier checklist and the FAQ each gained a "From the
  // newsroom" section linking the press releases that announce them, and each release page
  // gained a "More news" list (components/store/newsroom.tsx).
  '/faq': '2026-11-26',
  '/quality-standard': '2026-11-26',
  '/choosing-a-research-supplier': '2026-11-26',
  '/news/biomod-online-store-trybiomod': '2026-11-26',
  '/news/guide-to-reading-coa': '2026-11-26',
  // November 27: each compound reference page lists the collections that hold its products and
  // the other compound references of the same research area; three research-area collections
  // link the side-by-side page for two of their compounds. Epitalon, Kisspeptin-10 and Thymosin
  // Alpha-1 are in no published collection, so their pages did not change.
  '/compounds/bpc-157': '2026-12-13',
  '/compounds/dsip': '2026-12-13',
  '/compounds/ghk-cu': '2026-12-13',
  '/compounds/glutathione': '2026-11-27',
  '/compounds/kpv': '2026-12-13',
  '/compounds/mots-c': '2026-11-27',
  '/compounds/nad': '2026-11-27',
  '/compounds/pt-141': '2026-11-27',
  '/compounds/selank': '2026-12-13',
  '/compounds/semax': '2026-12-11',
  '/compounds/ss-31': '2026-11-27',
  '/collections/mitochondrial-research': '2026-11-27',
  '/collections/neuroscience-research': '2026-11-27',
  // November 28: each product that lists one CAS number of a published compound shows that
  // compound's reference data (formula, molecular weight, sequence, other names, PubChem record)
  // on its own page, with the same formula and weight in its Product markup. Blends and
  // multi-compound sprays and softgels did not change. Earlier dates for these pages: October 28
  // (BPC-157), October 29 (name-variant answers on ten vial pages) and November 4 (Semax, Selank,
  // Tesamorelin descriptions).
  '/product/aod-9604-10mg': '2026-12-04',
  '/product/softgel-chisel-aod-9604': '2026-12-06',
  '/product/bpc-157-10mg': '2026-12-04',
  '/product/forge-bpc-157-spray': '2026-12-09',
  '/product/cjc-1295-no-dac-10mg': '2026-12-04',
  '/product/dsip-10mg': '2026-12-11',
  '/product/epitalon-50mg': '2026-12-04',
  '/product/ghk-cu-50mg': '2026-12-04',
  '/product/glow-spray': '2026-12-09',
  '/product/glutathione-reduced-l-glutathione': '2026-12-06',
  '/product/kisspeptin-10mg': '2026-11-28',
  '/product/kpv-10mg': '2026-12-04',
  '/product/mots-c-10mg': '2026-12-04',
  '/product/mots-c-40mg': '2026-12-04',
  '/product/nad-500mg': '2026-12-04',
  '/product/flux-nad-spray': '2026-12-09',
  '/product/pt-141-10mg': '2026-12-04',
  '/product/selank': '2026-12-11',
  '/product/equil-selank-spray': '2026-12-11',
  '/product/semax': '2026-12-11',
  '/product/apex-semax-spray': '2026-12-11',
  '/product/ss-31-10mg': '2026-12-04',
  '/product/ss-31-50mg': '2026-12-04',
  '/product/tesamorelin-10mg': '2026-11-28',
  '/product/thymosin-alpha-1-10mg': '2026-11-28',
  // November 29: Melanotan II, O-304 and Tesofensine gained compound reference pages (values from
  // PubChem by CAS number). The reference index lists them, the SOLARA spray and the ERASER and
  // SCULPTOR softgels show their compound's reference data, and their batch records on /testing
  // link the new reference pages.
  '/compounds/melanotan-ii': '2026-11-29',
  '/compounds/o-304': '2026-11-29',
  '/compounds/tesofensine': '2026-11-29',
  '/product/solara-melanotan-ii-spray': '2026-12-09',
  '/product/softgel-sculptor-atx-304': '2026-12-09',
  '/product/softgel-eraser-tesofensine': '2026-12-09',
  // November 30: Dihexa, Ipamorelin, J-147 and Pinealon gained compound reference pages (values from
  // PubChem by CAS number). Run & Gun, the KLOW spray and the NEXUS and DELTA softgels show a
  // reference table with one row per listed compound, the reference index lists the four new
  // pages, and the NEXUS batch record on /testing links the Dihexa reference.
  '/testing': '2026-12-11',
  // The same day the growth hormone axis collection and the AOD 9604, CJC-1295 No DAC and Tesamorelin
  // reference pages gained a link to the Ipamorelin reference (Run & Gun is in that collection).
  '/compounds/aod-9604': '2026-11-30',
  '/compounds/cjc-1295-no-dac': '2026-11-30',
  '/compounds/tesamorelin': '2026-11-30',
  '/collections/growth-hormone-axis': '2026-11-30',
  '/compounds': '2026-12-11',
  '/compounds/dihexa': '2026-12-13',
  '/compounds/ipamorelin': '2026-11-30',
  '/compounds/j-147': '2026-12-13',
  // December 13: reference pages link the other references listed in the same product
  // (Epitalon and Pinealon through DELTA; the eight pages dated 2026-12-13 above and below).
  '/compounds/epitalon': '2026-12-13',
  '/compounds/pinealon': '2026-12-13',
  '/product/run-gun-10mg': '2026-12-04',
  '/product/klow-spray': '2026-12-09',
  '/product/softgel-nexus-dihexa-j-147': '2026-12-06',
  '/product/softgel-delta-pinealon-epithalon': '2026-12-11',
  // December 4, 2026: 25 product pages gained an "Other Biomod products that list <compound>" line
  // linking the other published products of the same compound (dates above set to this day).
  '/product/softgel-bionic-bpc-157-arginate-kpv-vitamin-e': '2026-12-09',
  '/product/ignite-pt-141-oxy-spray': '2026-12-09',
  // December 6, 2026: the product questions and batch note on the 14 spray and softgel pages say
  // "bottle" where they said "vial" (dates above set to this day, with Glutathione, whose contents
  // sentence lost a repeated "/ vial"); Acetic Acid Solution 1% no longer describes packs it does not have.
  '/product/acetic-acid-solution-1': '2026-12-06',
  // December 9, 2026: 2787a87 put the owner-approved ingredient lab reports on the batch record of
  // 14 published sprays and softgels (laboratory, report number, lab batch, date, purity and the
  // original PDF) and listed all of them on /testing. The dates were not moved that day; the 12
  // entries above and /testing are set to this day here, with NOCTIS and ZENITH below.
  // tests/sitemap-lastmod-v1.cjs reads lib/ingredient-reports-v1.json so this cannot drift again.
  '/product/noctis-blend-spray': '2026-12-11',
  '/product/zenith-semax-selank-spray': '2026-12-11',
  // December 11, 2026: ZENITH and NOCTIS came off their publication hold on December 7 but were not
  // yet listed under the compounds their catalog identity names. ZENITH is now listed under Semax and
  // Selank, NOCTIS under Pinealon, Selank and DSIP. ZENITH gained its compound table; both pages, the
  // Semax, Selank and DSIP vials, APEX, EQUIL and DELTA gained "Other Biomod products that list" links;
  // the four compound pages, /compounds and /testing list or link the two sprays. Those 14 entries
  // above are set to this day. The spray collection page groups by container and shows no compound
  // rows, so it did not change and is not dated. tests/compound-reference-v1.cjs holds the dates.
  // December 11, 2026: the Terms of Sale page lost its last line, a note left from the site rebuild
  // that called the terms a review draft (owner direction). tests/merchant-policies-v1.cjs keeps
  // that note, and wording about the site as software, off the policy pages.
  '/terms-of-sale': '2026-12-11',
  // December 14, 2026: the softgel page's description named the compounds of LUMEN, a held softgel,
  // and left out those of CHISEL, ERASER, NEXUS and SCULPTOR; it now names the six published softgels
  // and their listed compounds. Its structured data also lists those six product pages, the way
  // /shop lists the catalog. tests/softgels-item-list-v1.cjs holds both. (Earlier date: November 24,
  // the link to the spray collection.)
  '/softgels': '2026-12-14',
};

const later = (a: string, b: string) => (a > b ? a : b);

export function lastmodFor(path: string) {
  if (pageLastmod[path]) return later(pageLastmod[path], siteLastmod);
  if (path.startsWith('/product/')) return later(productLastmod, siteLastmod);
  const release = pressReleases.find(r => '/news/' + r.slug === path);
  return release ? later(release.date, siteLastmod) : siteLastmod;
}
