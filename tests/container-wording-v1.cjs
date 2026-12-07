/* Sprays and softgels ship in bottles. Their product questions, the FAQ structured data built from the
   same list, the description and the batch note must say so, and a product sold one at a time must not
   describe packs. Real SSR over the source catalog; no network, database or orders. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '..');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (name, parent, ...rest) {
  return resolve.call(this, name.startsWith('@/') ? path.join(root, name.slice(2)) : name, parent, ...rest);
};
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText, filename);
require.extensions['.css'] = module => { module.exports = new Proxy({ __esModule: true }, { get: (target, key) => key === '__esModule' ? true : key === 'default' ? new Proxy({}, { get: (_, name) => String(name) }) : String(key) }); };

const { products } = require('../lib/catalog.ts');
const { containerWord, packUnit, supportsPacks, packContents } = require('../lib/packs.ts');
const { eligibleDiscovery } = require('../lib/product-discovery.ts');
const { productQuestions } = require('../lib/product-questions.ts');
const { productDescription } = require('../lib/product-description.ts');
const { batchFor } = require('../lib/testing.ts');
const { ProductResearchDetails } = require('../components/store/product-research-details.tsx');
const { BatchPassport } = require('../components/store/batch-record.tsx');
const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));
const asText = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

const eligible = products.filter(eligibleDiscovery);
const bottles = eligible.filter(product => packUnit(product) === 'bottle');
const vials = eligible.filter(product => containerWord(product) === 'vial');
const singles = eligible.filter(product => !supportsPacks(product));
assert(bottles.length >= 10, 'sprays and softgels are covered');
assert(vials.length >= 15, 'vials are covered');
assert(singles.some(product => product.slug === 'acetic-acid-solution-1'), 'a product sold one at a time is covered');
for (const product of bottles) assert(product.categories.some(category => ['softgels', 'spray-products'].includes(category.slug)), product.slug);

for (const product of eligible) {
  const unit = containerWord(product);
  const questions = productQuestions(product);
  // The FAQPage markup joins exactly this text (lib/seo.ts), so checking the list checks the markup.
  const text = questions.map(item => item.question + ' ' + item.answer.join(' ')).join(' ');
  const contents = questions.find(item => item.id === 'contents');
  const buy = questions.find(item => item.id === 'buy');
  assert(contents && buy, product.slug + ': buy and contents questions');
  assert(!/not provided|undefined/.test(text), product.slug + ': no empty placeholder');
  assert(!/\/ (vial|bottle) /.test(text.replace(/\.$/, ' ')) || unit === 'container', product.slug + ': contents are not followed by a repeated container word');

  if (supportsPacks(product)) {
    assert.equal(contents.question, 'What is included in a single ' + unit + ' or pack?', product.slug);
    assert(buy.answer[0].startsWith('Choose a single ' + unit + ' or a 3, 5 or 10-pack'), product.slug + ': buy answer names the ' + unit);
    assert(contents.answer[0].startsWith('The listed contents for one ' + product.name + ' ' + unit + ' are ' + packContents(product).replace(/\s*\/\s*(vial|bottle)$/i, '') + '.'), product.slug + ': contents sentence');
    assert(contents.answer[1].includes('count complete ' + unit + 's. The listed contents apply to each ' + unit + '.'), product.slug + ': packs count ' + unit + 's');
  } else {
    assert.equal(contents.question, 'What is included in one order?', product.slug);
    assert(!/pack/i.test(contents.question + contents.answer.join(' ') + buy.answer.join(' ')), product.slug + ': no pack statement for a product without packs');
    assert(contents.answer[0].startsWith('Each unit ordered is one ' + product.name), product.slug);
  }

  if (unit !== 'vial') {
    assert(!/\bvials?\b/i.test(text), product.slug + ': questions never call a ' + unit + ' a vial');
    assert(!/\bvial label\b/i.test(productDescription(product).join(' ')), product.slug + ': description names the right label');
    // The rendered section may name a vial only inside the links to other products ("BPC-157 10 mg vial").
    const html = render(ProductResearchDetails, { product }).replace(/<p data-same-compound=[\s\S]*?<\/p>/g, '');
    assert(html.length > 0, product.slug + ': section renders');
    const questionsHtml = html.match(/<h3\b[\s\S]*?(?=<h3\b|<\/section>|$)/g) || [];
    for (const block of questionsHtml.slice(0, questions.length)) assert(!/\bvials?\b/i.test(asText(block)), product.slug + ': rendered question says vial: ' + asText(block).slice(0, 120));
  }
  if (batchFor(product.id, product)?.product_lot) {
    const note = asText(render(BatchPassport, { product }));
    assert(note.includes('Match this lot to the label on your ' + unit + '.'), product.slug + ': batch note names the ' + unit);
  }
}
console.log('container-wording-v1: ' + bottles.length + ' bottle products, ' + vials.length + ' vial products and ' + singles.length + ' single-order products checked');
