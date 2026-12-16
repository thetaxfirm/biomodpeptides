// Tells IndexNow (Bing, Yandex, Naver, Seznam, Yep share submissions) which live pages changed.
// Run after a production deploy that adds or changes public pages: node scripts/indexnow-submit-v1.mjs
// By default it sends only the sitemap addresses whose <lastmod> is in the last three days, so date
// a changed page in lib/sitemap-lastmod.ts. Other forms:
//   node scripts/indexnow-submit-v1.mjs --since=2026-12-14      pages dated on or after that day
//   node scripts/indexnow-submit-v1.mjs /product/kpv-10mg        named pages (must be in the sitemap)
//   node scripts/indexnow-submit-v1.mjs --all                    every page (only after a site-wide change)
// The key is public by design; IndexNow verifies it at https://trybiomod.com/<key>.txt.
import { parseIndexNowArgs, selectIndexNowUrls } from './indexnow-urls-v1.mjs';

const host = 'trybiomod.com';
const key = '7a2a2775e1f5d580b51600e5e34016f1';
const origin = 'https://' + host;
const options = parseIndexNowArgs(process.argv.slice(2));
const keyFile = await fetch(`${origin}/${key}.txt`);
if (!keyFile.ok || (await keyFile.text()).trim() !== key) throw new Error('Live key file missing or wrong; deploy first.');
const sitemap = await (await fetch(origin + '/sitemap.xml')).text();
if (!/<loc>/.test(sitemap)) throw new Error('Live sitemap is empty; nothing submitted.');
const urlList = selectIndexNowUrls(sitemap, origin, options);
const scope = options.all ? 'every sitemap page' : [options.since && `pages dated ${options.since} or later`, options.paths.length && `${options.paths.length} named`].filter(Boolean).join(' and ');
if (!urlList.length) {
  console.log(`IndexNow: no ${scope}; nothing submitted on ${new Date().toISOString()}`);
  process.exit(0);
}
const res = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify({ host, key, keyLocation: `${origin}/${key}.txt`, urlList }) });
console.log(`IndexNow ${res.status} ${res.statusText}: ${urlList.length} URLs submitted (${scope}) on ${new Date().toISOString()}`);
for (const url of urlList) console.log('  ' + url);
if (res.status >= 300) { console.log(await res.text()); process.exit(1); }
