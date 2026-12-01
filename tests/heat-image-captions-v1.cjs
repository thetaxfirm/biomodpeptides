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
  assert.deepEqual(Object.entries(branding).filter(([, filename]) => filename.endsWith('-silver-v40.webp')).map(([source]) => source).sort(), Object.keys(captions).map(slug => slug + '-v1.webp').sort(), 'Only the five HEAT products receive captions');
  for (const [slug, caption] of Object.entries(captions)) {
    const source = slug + '-v1.webp';
    assert.equal(branding[source], slug + '-silver-v40.webp', slug + ' uses its own approved caption artwork');
    const output = path.join(root, branding[source]);
    const [original, revised] = await Promise.all([
      sharp(path.join(root, slug + '-brand-v38.webp')).removeAlpha().raw().toBuffer({ resolveWithObject: true }),
      sharp(output).removeAlpha().raw().toBuffer({ resolveWithObject: true }),
    ]);
    assert.deepEqual(revised.info, original.info, slug + ' preserves canvas and channels');
    const rowBytes = original.info.width * original.info.channels;
    assert(original.data.subarray(0, 920 * rowBytes).equals(revised.data.subarray(0, 920 * rowBytes)), slug + ' preserves every bottle pixel');
    assert(original.data.subarray(1001 * rowBytes).equals(revised.data.subarray(1001 * rowBytes)), slug + ' preserves the lower margin');
    const captionBounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    for (let py = 920; py <= 1000; py++) {
      for (let px = 0; px < original.info.width; px++) {
        const offset = py * rowBytes + px * original.info.channels;
        let changed = false;
        for (let channel = 0; channel < original.info.channels; channel++) {
          if (original.data[offset + channel] !== revised.data[offset + channel]) changed = true;
        }
        if (!changed) continue;
        captionBounds.left = Math.min(captionBounds.left, px);
        captionBounds.top = Math.min(captionBounds.top, py);
        captionBounds.right = Math.max(captionBounds.right, px + 1);
        captionBounds.bottom = Math.max(captionBounds.bottom, py + 1);
      }
    }
    assert(Number.isFinite(captionBounds.left), slug + ' contains a visible caption');
    const svg = fs.readFileSync(output.replace(/\.webp$/, '.svg'), 'utf8');
    assert(svg.includes('<title>' + caption + '</title>'), slug + ' has the approved caption');
    assert(/<path\b[^>]*\btransform="[^"]*\bscale\(\s*-\d/.test(svg), slug + ' has horizontally mirrored caption glyphs');
    assert(svg.includes('fill="#85898f"'), slug + ' has silver lettering');
    const [bx, by, bw, bh] = frames[source].bounds;
    const scale = 760 / bh;
    const left = 500 - (bx + bw / 2) * scale;
    const top = 870 - (by + bh) * scale;
    // Check every changed pixel's outer edge in both real shared display frames.
    for (const [view, [x, y, width, height]] of [['normal', [0, 0, 1000, 1000]], ['enlarged', frames[source].zoom]]) {
      assert(left + captionBounds.left * scale >= x && left + captionBounds.right * scale <= x + width, slug + ' keeps caption width in the ' + view + ' view');
      assert(top + captionBounds.top * scale >= y && top + captionBounds.bottom * scale <= y + height, slug + ' keeps caption height in the ' + view + ' view');
    }
  }
  console.log('PASS: only five HEAT images changed, original bottle pixels preserved, silver mirrored captions fit normal and enlarged views');
})().catch(error => { console.error(error); process.exit(1); });
