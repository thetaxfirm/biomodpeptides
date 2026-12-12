// Owner, December 11, 2026: "biomod is registered not just trademarked anymore".
// The BIOMOD logo carries the registered mark, never the letters TM. The softgel line names
// (The Original RUO Softgel, World's First RUO Softgel) keep their TM: they are separate marks.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const TM = '™';

// 1. The logo files in use: a drawn registered mark, no TM, and no text element, so they look the
//    same on every device whatever fonts it has.
for (const name of ['logo-navy-registered-v41.svg', 'logo-white-registered-v41.svg']) {
  const svg = read(`public/brand/${name}`);
  assert(svg.includes('<g id="registered-mark">'), `${name} carries the registered mark`);
  assert(!svg.includes(TM), `${name} has no TM`);
  assert(!/<text[\s>]/.test(svg), `${name} needs no font`);
}
// The link-preview picture is the same logo: 1320 x 381 PNG.
const png = fs.readFileSync(path.join(root, 'public/brand/logo-navy-registered-v41.png'));
assert.equal(png.readUInt32BE(16), 1320);
assert.equal(png.readUInt32BE(20), 381);

// 2. The shared header, footer and email-preferences page show it.
assert(read('components/store/header.tsx').includes('/brand/logo-navy-registered-v41.svg'), 'header logo');
assert(read('components/store/content.tsx').includes('/brand/logo-white-registered-v41.svg'), 'footer logo');
assert(read('app/api/email-offer/unsubscribe/route.ts').includes('/brand/logo-navy-registered-v41.svg'), 'email preferences logo');

// 3. Nothing the store serves points at a TM logo file, and no copy puts TM after the BIOMOD name.
const tmLogo = /logo-[a-z]+-tm-v\d+/;
const tmAfterName = new RegExp(`biomod\\s*(?:${TM}|&trade;|&#8482;|&#x2122;|\\(tm\\))`, 'i');
const offenders = [];
for (const folder of ['app', 'components', 'lib', 'content']) {
  const base = path.join(root, folder);
  if (!fs.existsSync(base)) continue;
  for (const entry of fs.readdirSync(base, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.(?:tsx?|css|json|mdx?|html)$/.test(entry.name)) continue;
    const file = path.join(entry.parentPath ?? entry.path, entry.name);
    const text = fs.readFileSync(file, 'utf8');
    if (tmLogo.test(text)) offenders.push(`${path.relative(root, file)}: points at a TM logo file`);
    if (tmAfterName.test(text)) offenders.push(`${path.relative(root, file)}: TM after the BIOMOD name`);
  }
}
assert.deepEqual(offenders, []);

// 4. The softgel line names keep their TM.
assert(read('components/store/brand-story.tsx').includes(`The Original RUO Softgel${TM}`), 'softgel mark keeps its TM');

console.log('registered mark tests passed');
