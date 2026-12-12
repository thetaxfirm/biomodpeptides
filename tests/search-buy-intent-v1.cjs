/* Buy-intent titles, visible product questions and their FAQPage markup, with isolated settings.
 * No network, credentials, production bindings or data writes. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText, filename);
const { products } = require('../lib/catalog.ts');
const publication = require('../lib/seo-publication-v1.json');
const { seoConfig, pageInfo, sitemapPaths } = require('../lib/seo-policy.ts');
const { productQuestions, productLabel } = require('../lib/product-questions.ts');
const { researchFaqGroups, researchFaqSchemaItems } = require('../lib/research-faq.ts');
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
    if (request === 'next/headers') return { headers: async () => new Map([['host', 'trybiomod.com']]) };
    if (request === './public-catalog') return { publicCatalog: async () => snapshot };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { routeStructuredData, routeMetadata } = require('../lib/seo.ts');
const node = (data, type) => data['@graph'].find(item => item['@type'] === type);

(async () => {
  // Searched phrases appear in titles and descriptions where they are true.
  assert.match(pageInfo('/').title, /^Buy Research Compounds/);
  assert.match(pageInfo('/shop').title, /^Buy Research Compounds/);
  assert.match(pageInfo('/faq').title, /Buy Research Compounds/);
  assert.match(pageInfo('/').description, /BPC-157 10mg/);
  const bpc = products.find(p => p.slug === 'bpc-157-10mg');
  assert.equal(productLabel(bpc), 'BPC-157 10mg');
  const wolverine = products.find(p => p.slug === 'wolverine-10mg');
  assert(productQuestions(bpc).some(q => q.answer.join(' ').includes('BPC157 and BPC 157')));
  assert(productQuestions(wolverine).some(q => q.id === 'blend-contents' && q.answer.join(' ').includes('not 10 mg of BPC-157 plus 10 mg of TB-500')));
  assert(productQuestions(bpc).some(q => q.id === 'compare-blend'));
  assert(productQuestions(wolverine).some(q => q.id === 'compare-blend'));

  // Name variants: only eligible, unheld listings; each spelling reaches the visible answer, the
  // FAQ markup source and the meta description; kisspeptin keeps its narrower wording.
  const { productNameVariants } = require('../lib/product-names.ts');
  const { productReviewBlocks } = require('../lib/seo-policy.ts');
  for (const [slug, names] of Object.entries(productNameVariants)) {
    assert(publication.productSlugs.includes(slug) && !productReviewBlocks[slug], slug + ' must be an eligible, unheld listing');
    const product = products.find(p => p.slug === slug);
    const question = productQuestions(product).find(q => q.id === 'name-variants');
    const description = pageInfo('/product/' + slug).description;
    for (const name of names) {
      assert((question.question + ' ' + question.answer.join(' ')).includes(name), slug + ' answer names ' + name);
      assert(description.includes(name), slug + ' description names ' + name);
    }
    assert(/^[A-Z0-9]/.test(question.answer[0]) && question.answer[0].includes('similar name does not establish identical contents'));
    assert(description.endsWith('For laboratory research only.'));
  }
  assert.match(productQuestions(products.find(p => p.slug === 'kisspeptin-10mg')).find(q => q.id === 'name-variants').answer[0], /kisspeptin alone can also refer to longer forms/);
  for (const slug of Object.keys(productReviewBlocks)) {
    const held = products.find(p => p.slug === slug);
    if (held && slug !== 'wolverine-10mg') assert(!productQuestions(held).some(q => q.id === 'name-variants'), slug + ' is held: no name-variant promotion');
  }
  assert.equal(pageInfo('/product/bpc-157-10mg').title, 'Buy BPC-157 10mg Vials');
  assert.equal(pageInfo('/product/bpc-157-10mg').name, 'BPC-157 10mg Research Vial');
  assert.equal(routeMetadata('/product/bpc-157-10mg', new URLSearchParams(), config).title.absolute, 'Buy BPC-157 10mg Vials | Biomod');
  for (const path of sitemapPaths(config).filter(path => ['/', '/shop', '/faq'].includes(path) || path.startsWith('/product/'))) {
    const info = pageInfo(path), title = path === '/' ? info.title : info.title + ' | Biomod';
    assert(title.length <= 60 && title.length >= 25, 'Title fits a result line: ' + title);
    assert(info.description.length <= 155, 'Description fits a result snippet: ' + path);
    assert(!/\b(dos(e|ing)|treat|cure|heal|human use)\b/i.test(info.title + ' ' + info.description.replace(/not for human or animal use/i, '')), 'No dosing or medical claims: ' + path);
  }

  // A spray is sold under a mark, so its title also names the listed compound when it fits.
  // The compound comes from the catalog record; blends too long for a 60-character title and
  // vials keep their mark-only titles, and the Product name is unchanged.
  const sprayTitles = {
    'apex-semax-spray': 'Buy APEX Semax 60mg Spray', 'equil-selank-spray': 'Buy EQUIL Selank 60mg Spray',
    'flux-nad-spray': 'Buy FLUX NAD+ 1000mg Spray', 'forge-bpc-157-spray': 'Buy FORGE BPC-157 50mg Spray',
    'glow-spray': 'Buy GLOW GHK-Cu 100mg Spray', 'ignite-pt-141-oxy-spray': 'Buy IGNITE PT-141 + Oxy 35mg Spray',
    'solara-melanotan-ii-spray': 'Buy SOLARA Melanotan II 20mg Spray', 'klow-spray': 'Buy KLOW GHK-Cu + BPC-157 + KPV 140mg Spray',
  };
  const { compound } = require('../lib/catalog.ts');
  for (const [slug, title] of Object.entries(sprayTitles)) {
    const product = products.find(p => p.slug === slug), info = pageInfo('/product/' + slug);
    assert(publication.productSlugs.includes(slug), slug + ' is a published spray');
    assert.equal(info.title, title);
    assert.equal(info.name, `${product.name} ${title.match(/\d+mg/)[0]} Spray`, slug + ': Product name keeps the mark-only form');
    assert(compound(product).startsWith(title.slice(('Buy ' + product.name + ' ').length).replace(/ \d+mg Spray$/, '')), slug + ': the titled compound is the catalog compound');
    assert.equal(routeMetadata('/product/' + slug, new URLSearchParams(), config).title.absolute, title + ' | Biomod');
  }
  // Softgels name their compound the same way, after the RUO Softgel category; a blend too
  // long for the limit keeps the mark. HEAT products are name-only and never get a compound.
  assert.equal(pageInfo('/product/softgel-chisel-aod-9604').title, 'Buy CHISEL AOD 9604 RUO Softgels, 60 caps');
  assert.equal(pageInfo('/product/softgel-eraser-tesofensine').title, 'Buy ERASER Tesofensine RUO Softgels, 60 caps');
  assert.equal(pageInfo('/product/softgel-bionic-bpc-157-arginate-kpv-vitamin-e').title, 'Buy BIONIC RUO Softgels, 60 caps');
  for (const heat of products.filter(p => /heat/i.test(p.slug))) assert.equal(pageInfo('/product/' + heat.slug).title, 'Buy ' + pageInfo('/product/' + heat.slug).name, heat.slug + ': HEAT title is name-only');
  // Snippets never nest parentheses and stay within 155 characters.
  assert.equal(pageInfo('/product/flux-nad-spray').description, 'Buy FLUX 1000mg (NAD+, Nicotinamide Adenine Dinucleotide): single bottles or 3, 5 and 10-packs, batch records and U.S. shipping. Research use only.');
  for (const product of products) assert(!/\([^()]*\(/.test(pageInfo('/product/' + product.slug).description), product.slug + ': no nested parentheses');
  assert.equal(pageInfo('/product/kpv-10mg').title, 'Buy KPV 10mg Research Vial');

  for (const slug of publication.productSlugs) {
    const path = '/product/' + slug;
    const data = await routeStructuredData(path, config);
    const product = products.find(p => p.slug === slug);
    assert.equal(node(data, 'Product').name, pageInfo(path).name, slug + ': Product name has no "Buy" prefix');
    const faq = node(data, 'FAQPage');
    assert(faq, slug + ': FAQPage present');
    const visible = productQuestions(snapshot.products.find(p => p.id === product.id));
    assert.deepEqual(faq.mainEntity.map(q => [q.name, q.acceptedAnswer.text]), visible.map(q => [q.question, q.answer.join(' ')]), slug + ': markup mirrors visible questions');
    assert.equal(faq.mainEntity[0].name, `How do I buy ${productLabel(product)}?`);
  }
  assert.equal(node(await routeStructuredData('/product/bpc-157-10mg', config), 'FAQPage').mainEntity[0].name, 'How do I buy BPC-157 10mg?');

  const faqData = await routeStructuredData('/faq', config);
  const faq = node(faqData, 'FAQPage');
  assert.equal(faq.mainEntity[0].name, 'How do I buy research compounds from Biomod?');
  assert.equal(faq.mainEntity.length, researchFaqSchemaItems().length);
  assert(!faq.mainEntity.some(q => q.name === 'Where does Biomod ship?'), 'Live-rendered shipping answer stays out of the markup');
  assert.equal(researchFaqGroups[0].questions[0].href, '/shop');
  for (const path of ['/', '/shop', '/about']) assert(!node(await routeStructuredData(path, config), 'FAQPage'), path + ': no FAQPage without visible questions');

  const org = node(faqData, 'Organization');
  assert.equal(org.logo, origin + '/brand/logo-navy-registered-v41.png');
  assert(fs.statSync(require('node:path').join(__dirname, '../public/brand/logo-navy-registered-v41.png')).size > 1000);
  console.log('PASS: buy-intent titles within length, Product names without "Buy", product and /faq FAQPage mirror visible answers, PNG logo');
})().catch(error => { console.error(error); process.exit(1); });
