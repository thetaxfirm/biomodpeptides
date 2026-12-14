import type { Metadata } from 'next';
import { runtime } from './runtime';
import { canonicalPath, fullTitle, indexableProducts, mayIndex, pageInfo, productAt, seoConfig, privatePath, type SEOConfig } from './seo-policy';
import { imagePath } from './catalog';
import { schemaAvailability } from './availability';
import { publicCatalog } from './public-catalog';
import { merchantPolicies } from './merchant-policies';
import { certificateProperties } from './certificate-schema';
import { productQuestions } from './product-questions';
import { productDescription } from './product-description';
import { researchFaqSchemaItems } from './research-faq';
import { pressReleaseAt } from './press-releases';
import { compoundAt, comparisonAt, compoundQuestions, referenceDataFor } from './compound-reference';
import { collectionAt } from './collections';
import { storeLocationNodes } from './store-locations';
import { products as catalogProducts, productFormat } from './catalog';
import { eligibleDiscovery, productHeading } from './product-discovery';
import { headers } from 'next/headers';

export const currentSEO = () => seoConfig(runtime());
export function seoForOrigin(origin: string) {
  const config = currentSEO();
  return config.enabled && origin !== config.publicOrigin ? { ...config, enabled: false, origin: seoConfig().origin } : config;
}
export async function requestSEO() {
  const config = currentSEO();
  const host = (await headers()).get('host');
  if (config.enabled && host !== new URL(config.publicOrigin).host) return { ...config, enabled: false, origin: seoConfig().origin };
  return config;
}
export function routeMetadata(path: string, query: URLSearchParams = new URLSearchParams(), config: SEOConfig = currentSEO()): Metadata {
  const info = pageInfo(path);
  const index = mayIndex(path, query, config);
  const follow = config.enabled && !privatePath(path);
  const canonical = config.origin + canonicalPath(path);
  const title = fullTitle(path, info.title);
  const p = productAt(path);
  // Public editorial/store pages use the current brand mark. Product previews keep
  // their own catalog images; private, held and preview routes get no new artwork.
  const shareImage = !p && index ? { url: config.origin + '/brand/logo-navy-registered-v41.png',
    width: 1320, height: 381, type: 'image/png', alt: 'Biomod Research Supply Company logo' } : null;
  return {
    title: { absolute: title }, description: info.description,
    // Bing Webmaster Tools ownership tags (same keys as public/BingSiteAuth.xml). Home page only; keep both.
    // ChatGPT business profile ownership tag (Dec 9 2026, owner request). Home page only, on every home URL.
    ...(path === '/' ? { verification: { other: {
      'business-profile-verification': 'e84Gcr3KJr3HIdoCjT8Y3fnZqoZ2EOkEIIMQV6oSYNk',
      ...(index ? { 'msvalidate.01': ['F209A141EE30ECCDF3114455FCA48BEE', 'C98CEC8E8D91252EB1DC2470FF5A6BB6'] } : {}),
    } } } : {}),
    alternates: { canonical },
    robots: { index, follow, googleBot: { index, follow, 'max-image-preview': index ? 'large' : 'none' } },
    openGraph: { type: 'website', locale: 'en_US', siteName: 'Biomod Research Supply Company', title, description: info.description, url: canonical,
      ...(p ? { images: [{ url: config.origin + imagePath(p), alt: p.image.alt || p.name }] } : shareImage ? { images: [shareImage] } : {}) },
    twitter: { card: 'summary', title, description: info.description,
      ...(shareImage ? { images: [{ url: shareImage.url, alt: shareImage.alt }] } : {}) },
  };
}
const faqPage = (url: string, items: { question: string; answer: string }[]) => ({ '@type': 'FAQPage', '@id': url + '#faq', url,
  mainEntity: items.map(item => ({ '@type': 'Question', name: item.question, acceptedAnswer: { '@type': 'Answer', text: item.answer } })) });
export async function routeStructuredData(path: string, config: SEOConfig = currentSEO()) {
  const clean = canonicalPath(path), info = pageInfo(path), p = productAt(path);
  if (!mayIndex(path, new URLSearchParams(), config)) return null;
  // Stable policies are defined on their own pages and repeated on eligible
  // products, so every Offer reference also resolves within its document.
  const policies = p || clean === '/shipping-policy' || clean === '/returns-refunds' ? await merchantPolicies(config.origin) : null;
  const organization = { '@type': 'Organization', '@id': config.origin + '/#organization', name: 'Biomod Research Supply Company', alternateName: ['TryBiomod', 'BIOMOD'], description: 'Biomod Research Supply Company supplies lyophilized compound vials for laboratory research through TryBiomod.com. Not for human or animal use.', url: config.origin, logo: config.origin + '/brand/logo-navy-registered-v41.png', email: 'contact@trybiomod.com',
    ...(policies ? { hasMerchantReturnPolicy: policies.hasMerchantReturnPolicy } : {}),
    ...(policies?.hasShippingService ? { hasShippingService: policies.hasShippingService } : {}),
  };
  // A collection page lists its indexable products the way the shop page lists the whole catalog.
  const collection = clean.startsWith('/collections/') ? collectionAt(clean.slice(13)) : undefined;
  // The softgel page lists its indexable softgels the same way; held softgels are shown on the page but never listed.
  const softgels = clean === '/softgels';
  const listed = clean === '/shop' ? indexableProducts(config) : softgels ? indexableProducts(config).filter(item => productFormat(item) === 'Softgels')
    : collection ? indexableProducts(config).filter(item => collection.products.includes(item.slug)) : null;
  const graph: Record<string, unknown>[] = [organization,
    { '@type': 'WebSite', '@id': config.origin + '/#website', url: config.origin, name: 'Biomod Research Supply Company', alternateName: ['TryBiomod', 'BIOMOD'], publisher: { '@id': organization['@id'] } },
    { '@type': listed ? ['WebPage', 'CollectionPage'] : 'WebPage', '@id': config.origin + clean + '#page', url: config.origin + clean, name: info.title, description: info.description, isPartOf: { '@id': config.origin + '/#website' },
      ...(listed ? { mainEntity: { '@id': config.origin + clean + '#products' } } : {}) },
  ];
  // The shop grid links every product page; the list names the ones search engines may index,
  // in the grid's order, so the catalog page states which product pages belong to it.
  if (listed) graph.push({ '@type': 'ItemList', '@id': config.origin + clean + '#products', name: collection ? collection.title : softgels ? 'RUO softgels' : 'Research compounds',
    numberOfItems: listed.length,
    itemListElement: listed.map((item, index) => ({ '@type': 'ListItem', position: index + 1,
      name: pageInfo('/product/' + item.slug).name, url: config.origin + '/product/' + item.slug })) });
  if (collection) graph.push({ '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Shop', item: config.origin + '/shop' },
    { '@type': 'ListItem', position: 2, name: 'Collections', item: config.origin + '/collections' },
    { '@type': 'ListItem', position: 3, name: collection.name, item: config.origin + clean },
  ] });
  if (p) graph.push({ '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Shop', item: config.origin + '/shop' },
    { '@type': 'ListItem', position: 2, name: p.name, item: config.origin + clean },
  ] });
  if (p) {
    const snapshot = await publicCatalog();
    const live = snapshot.products.find(item => item.id === p.id);
    graph.push({ '@type': 'Product', '@id': config.origin + clean + '#product',
      // The listing facts the Description tab shows, after the searched phrase.
      name: info.name || info.title, description: [info.description, ...productDescription(live ? { ...p, ...live } : p)].join(' '), url: config.origin + clean,
      image: config.origin + imagePath(p), ...(p.sku?.trim() ? { sku: p.sku.trim() } : {}),
      brand: { '@type': 'Brand', name: 'BIOMOD' }, category: p.categories[0]?.name,
      additionalProperty: [...(p.identity ? [{ '@type': 'PropertyValue', name: 'Compound', value: p.identity }] : []),
        ...(p.sizes[0] ? [{ '@type': 'PropertyValue', name: 'Container contents', value: p.sizes[0] }] : []),
        ...(p.casNumber ? [{ '@type': 'PropertyValue', name: 'CAS', value: p.casNumber }] : []),
        // Same rule as the visible reference section: single-CAS products of a published compound only.
        ...(eligibleDiscovery(p) && referenceDataFor(p) ? [{ '@type': 'PropertyValue', name: 'Molecular formula', value: referenceDataFor(p)!.formula },
          { '@type': 'PropertyValue', name: 'Molecular weight', value: referenceDataFor(p)!.weight, unitText: 'g/mol' }] : []),
        ...(snapshot.verified && live ? certificateProperties(p.id, live) : [])],
      ...(snapshot.verified && live && live.price > 0 ? { offers: { '@type': 'Offer', url: config.origin + clean,
        priceCurrency: 'USD', price: (live.price / 100).toFixed(2),
        ...(live.activeSale && !live.activePreorder && Number.isFinite(Date.parse(live.activeSale.ends)) ? { priceValidUntil: new Date(live.activeSale.ends).toISOString().slice(0, 10) } : {}),
        availability: schemaAvailability(live),
        seller: { '@id': organization['@id'] },
        ...(policies ? { hasMerchantReturnPolicy: { '@id': policies.hasMerchantReturnPolicy['@id'] } } : {}),
        ...(policies?.hasShippingService ? { shippingDetails: { '@type': 'OfferShippingDetails', hasShippingService: { '@id': policies.hasShippingService['@id'] } } } : {}),
      } } : {}) });
    // Mirrors the visible Product questions, using the live product so lot status matches.
    graph.push(faqPage(config.origin + clean, productQuestions(live ? { ...p, ...live } : p).map(item => ({ question: item.question, answer: item.answer.join(' ') }))));
  }
  const release = pressReleaseAt(clean);
  if (release) graph.push({ '@type': 'NewsArticle', '@id': config.origin + clean + '#article', mainEntityOfPage: { '@id': config.origin + clean + '#page' },
    headline: release.headline, description: release.summary, datePublished: release.date, dateModified: release.date,
    image: config.origin + '/brand/logo-navy-registered-v41.png', author: { '@id': organization['@id'] }, publisher: { '@id': organization['@id'] },
    articleBody: release.body.join(' ') });
  // Compound reference pages: breadcrumbs, and question markup mirroring the visible questions.
  const compound = clean.startsWith('/compounds/') ? compoundAt(clean.slice(11)) : undefined;
  const comparison = clean.startsWith('/compare/') ? comparisonAt(clean.slice(9)) : undefined;
  if (compound || comparison) graph.push({ '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Compound reference', item: config.origin + '/compounds' },
    { '@type': 'ListItem', position: 2, name: info.title, item: config.origin + clean },
  ] });
  if (compound) graph.push(faqPage(config.origin + clean, compoundQuestions(compound,
    compound.products.map(slug => catalogProducts.find(p => p.slug === slug)).filter(p => p && eligibleDiscovery(p)).map(p => productHeading(p!)))));
  // Question markup mirrors the visible /faq answers exactly.
  if (clean === '/locations') graph.push(...storeLocationNodes(config.origin, String(organization['@id'])));
  if (clean === '/faq') graph.push(faqPage(config.origin + clean, researchFaqSchemaItems().map(item => ({ question: item.question, answer: item.answer }))));
  return { '@context': 'https://schema.org', '@graph': graph };
}
// Escape characters that could end a script tag or break inline JSON. Written without unicode escape sequences on purpose.
const BACKSLASH = String.fromCharCode(92), LINE_SEP = String.fromCharCode(0x2028), PARA_SEP = String.fromCharCode(0x2029);
export const jsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, BACKSLASH + 'u003c').replaceAll(LINE_SEP, BACKSLASH + 'u2028').replaceAll(PARA_SEP, BACKSLASH + 'u2029');
