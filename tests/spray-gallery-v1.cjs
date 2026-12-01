// Spray product pages: every spray has listed contents, both supplied pictures,
// and contents that agree with the catalog's own total where the catalog has one.
require('tsx/cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const root = path.resolve(__dirname, '..');
const { products } = require('../lib/catalog.ts');
const { packContents } = require('../lib/packs.ts');
const { sprayDetails, spraySize, sprayBottlesImage, sprayLabelImage, isBlend } = require('../lib/spray-details.ts');
const { softgelDetails } = require('../lib/softgel-details.ts');
(async () => {
  const sprays = products.filter(product => product.categories.some(category => category.slug === 'spray-products'));
  assert.equal(sprays.length, 10);
  assert.deepEqual(Object.keys(sprayDetails).map(Number).sort((a, b) => a - b), sprays.map(product => product.id).sort((a, b) => a - b), 'Details exist for exactly the spray products');
  assert.equal(spraySize, '15 ml · 200 sprays');
  for (const product of sprays) {
    const details = sprayDetails[product.id];
    assert(details.compounds.length >= 1 && /^\d+ mg$/.test(details.perBottle), product.slug + ' has compounds and a per-bottle amount');
    const listed = /^(\d+)mg \/ bottle$/.exec(packContents(product));
    if (listed) assert.equal(details.perBottle, listed[1] + ' mg', product.slug + ' matches the catalog total');
    if (details.perSpray) assert(/^\d+(\.\d+)? (mg|mcg)$/.test(details.perSpray));
    for (const [file, size] of [[sprayBottlesImage(product), [1984, 2114]], [sprayLabelImage(product), [769, 591]]]) {
      const full = path.join(root, 'public', file);
      assert(fs.existsSync(full), file + ' exists');
      assert(fs.statSync(full).size <= 150 * 1024, file + ' is at most 150 KB');
      const meta = await sharp(full).metadata();
      assert.deepEqual([meta.width, meta.height], size, file + ' keeps the supplied size');
    }
  }
  assert.equal(sprayDetails[775].perSpray, undefined, 'NOCTIS lists no per-spray amount because its label prints none');
  assert(isBlend(sprayDetails[768]) && !isBlend(sprayDetails[773]));
  assert(!Object.keys(sprayDetails).some(id => softgelDetails[id]), 'No product is both a softgel and a spray');
  const gallery = fs.readFileSync(path.join(root, 'components/store/product-gallery.tsx'), 'utf8');
  assert(gallery.includes('<SprayGallery') && gallery.includes('<SoftgelGallery'));
  assert(fs.readFileSync(path.join(root, 'components/store/catalog.tsx'), 'utf8').includes('<ProductContents product={p}/>'), 'The product page lists contents outside the gallery');
  console.log('PASS: ten sprays have contents matching the catalog, both supplied pictures at size and weight, and the gallery and on-page contents are wired in');
})().catch(error => { console.error(error); process.exit(1); });
