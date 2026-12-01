/* The five approved captions must not change the original bottle artwork. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const branding = require('../lib/vial-branding-v37.json');
const frames = require('../lib/vial-image-frames-v14.json');
const root = path.join(__dirname, '..', 'public', 'products');
const captions = {
  'heat-t-20mg': 'Dual receptor agonist',
  'heat-r-20mg': 'Triple receptor agonist',
  'heat-r-30mg': 'Triple receptor agonist',
  'c-heat-10mg': 'C analogue',
  'c-heat-s-10mg': 'Combination CS',
};

(async () => {
  assert.deepEqual(Object.entries(branding).filter(([, filename]) => filename.endsWith('-silver-v39.webp')).map(([source]) => source).sort(), Object.keys(captions).map(slug => slug + '-v1.webp').sort(), 'Only the five HEAT products receive captions');
  for (const [slug, caption] of Object.entries(captions)) {
    const source = slug + '-v1.webp';
    const output = path.join(root, branding[source]);
    const [original, revised] = await Promise.all([
      sharp(path.join(root, slug + '-brand-v38.webp')).removeAlpha().raw().toBuffer({ resolveWithObject: true }),
      sharp(output).removeAlpha().raw().toBuffer({ resolveWithObject: true }),
    ]);
    assert.deepEqual(revised.info, original.info, slug + ' preserves canvas and channels');
    const rowBytes = original.info.width * original.info.channels;
    assert(original.data.subarray(0, 920 * rowBytes).equals(revised.data.subarray(0, 920 * rowBytes)), slug + ' preserves every bottle pixel');
    assert(original.data.subarray(1001 * rowBytes).equals(revised.data.subarray(1001 * rowBytes)), slug + ' preserves the lower margin');
    assert(!original.data.equals(revised.data), slug + ' contains a visible caption');
    const svg = fs.readFileSync(output.replace(/\.webp$/, '.svg'), 'utf8');
    assert(svg.includes('<title>' + caption + '</title>'), slug + ' has the approved caption');
    assert(svg.includes('scale(-1 1)'), slug + ' has mirrored lettering');
    assert(svg.includes('fill="#85898f"'), slug + ' has silver lettering');
    const [x, y, width, height] = frames[source].zoom;
    const [bx, by, bw, bh] = frames[source].bounds;
    const scale = 760 / bh;
    const left = 500 - (bx + bw / 2) * scale;
    const top = 870 - (by + bh) * scale;
    // Full caption envelope in source pixels, including the widest phrase and descenders.
    assert(left + 245 * scale >= x && left + 835 * scale <= x + width, slug + ' keeps caption width in the enlarged view');
    assert(top + 925 * scale >= y && top + 980 * scale <= y + height, slug + ' keeps caption height in the enlarged view');
  }
  console.log('PASS: only five HEAT images changed, original bottle pixels preserved, silver mirrored captions fit enlarged views');
})().catch(error => { console.error(error); process.exit(1); });
