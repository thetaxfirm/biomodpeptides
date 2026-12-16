/* An IndexNow run sends only the pages that changed: sitemap addresses dated on or after the
 * cut-off (default: the last three days), plus any page named on the command line, and every page
 * only when asked with --all. Named pages must be in the sitemap; other hosts are never sent.
 * No network, credentials or data writes. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const { sitemapEntries, selectIndexNowUrls, parseIndexNowArgs, daysBefore } = await import('../scripts/indexnow-urls-v1.mjs');
  const origin = 'https://trybiomod.com';
  const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset>
<url><loc>${origin}</loc><lastmod>2026-12-08</lastmod></url>
<url><loc>${origin}/softgels</loc><lastmod>2026-12-14</lastmod></url>
<url><loc>${origin}/product/kpv-10mg</loc><lastmod>2026-12-13T10:00:00.000Z</lastmod></url>
<url><loc>${origin}/faq</loc></url>
<url><loc>https://biomodpro.com/shop</loc><lastmod>2026-12-16</lastmod></url>
</urlset>`;

  assert.equal(sitemapEntries(xml).length, 5);
  assert.deepEqual(selectIndexNowUrls(xml, origin, { since: '2026-12-13' }), [`${origin}/softgels`, `${origin}/product/kpv-10mg`, `${origin}/faq`], 'dated on or after the cut-off, plus undated pages');
  assert.deepEqual(selectIndexNowUrls(xml, origin, { since: '2026-12-15' }), [`${origin}/faq`]);
  assert.deepEqual(selectIndexNowUrls(xml, origin, { all: true }), [origin, `${origin}/softgels`, `${origin}/product/kpv-10mg`, `${origin}/faq`], '--all sends this site only');
  assert.deepEqual(selectIndexNowUrls(xml, origin, { since: '2026-12-15', paths: ['/product/kpv-10mg'] }), [`${origin}/product/kpv-10mg`, `${origin}/faq`]);
  assert.deepEqual(selectIndexNowUrls(xml, origin, { paths: ['softgels'] }), [`${origin}/softgels`], 'named pages alone');
  assert.throws(() => selectIndexNowUrls(xml, origin, { paths: ['/product/not-listed'] }), /Not in the live sitemap/);
  assert.throws(() => selectIndexNowUrls(xml, origin, { since: '12/13/2026' }), /YYYY-MM-DD/);
  assert.ok(!selectIndexNowUrls(xml, origin, { all: true }).some(url => url.includes('biomodpro')), 'Biomod Pro is never sent');

  const now = new Date('2026-12-16T20:00:00Z');
  assert.equal(daysBefore(now, 3), '2026-12-13');
  assert.deepEqual(parseIndexNowArgs([], now), { all: false, since: '2026-12-13', paths: [] }, 'default is the last three days, not the whole sitemap');
  assert.deepEqual(parseIndexNowArgs(['--all'], now), { all: true, since: '', paths: [] });
  assert.deepEqual(parseIndexNowArgs(['--since=2026-12-01', '/faq'], now), { all: false, since: '2026-12-01', paths: ['/faq'] });
  assert.deepEqual(parseIndexNowArgs(['/faq'], now), { all: false, since: '', paths: ['/faq'] });
  assert.throws(() => parseIndexNowArgs(['--everything'], now), /Unknown option/);

  const script = fs.readFileSync(path.join(__dirname, '../scripts/indexnow-submit-v1.mjs'), 'utf8');
  assert.match(script, /selectIndexNowUrls\(sitemap, origin, options\)/, 'the submit script uses the selection');
  assert.doesNotMatch(script, /matchAll\(\/<loc>/, 'the submit script no longer sends every <loc> directly');
  console.log('indexnow changed-only v1: ok');
})().catch(error => { console.error(error); process.exit(1); });
