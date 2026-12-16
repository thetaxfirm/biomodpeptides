// Chooses which sitemap addresses an IndexNow run sends.
// IndexNow is for added, changed or removed pages: Bing asks sites not to resend unchanged
// addresses, and a site that sends its whole sitemap every day gives the engines no signal about
// what actually changed. So a run sends only the addresses whose sitemap <lastmod> falls on or
// after a cut-off date, unless it is asked for everything (--all) or for named pages.

/** Reads <url> entries from a sitemap: [{ loc, lastmod }] (lastmod is '' when absent). */
export function sitemapEntries(xml) {
  return [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(match => {
    const loc = /<loc>\s*([^<\s]+)\s*<\/loc>/.exec(match[1])?.[1] ?? '';
    const lastmod = /<lastmod>\s*([^<\s]+)\s*<\/lastmod>/.exec(match[1])?.[1] ?? '';
    return { loc, lastmod };
  }).filter(entry => entry.loc);
}

/** YYYY-MM-DD for `days` days before `now` (UTC). */
export function daysBefore(now, days) {
  return new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10);
}

/**
 * The addresses one run sends.
 * options.all: every address on the site. options.since: YYYY-MM-DD cut-off.
 * options.paths: extra pages named by path or full address; each must be in the sitemap.
 * An address with no lastmod is sent, so an undated page is never left out.
 */
export function selectIndexNowUrls(xml, origin, options = {}) {
  const entries = sitemapEntries(xml).filter(entry => entry.loc.startsWith(origin + '/') || entry.loc === origin);
  const known = new Set(entries.map(entry => entry.loc));
  const named = (options.paths ?? []).map(path => path.startsWith('http') ? path : origin + (path.startsWith('/') ? path : '/' + path));
  const unknown = named.filter(url => !known.has(url));
  if (unknown.length) throw new Error('Not in the live sitemap: ' + unknown.join(', '));
  if (options.all) return entries.map(entry => entry.loc);
  if (options.since && !/^\d{4}-\d{2}-\d{2}$/.test(options.since)) throw new Error('--since needs a YYYY-MM-DD date');
  const picked = new Set(named);
  if (options.since) for (const entry of entries) if (!entry.lastmod || entry.lastmod.slice(0, 10) >= options.since) picked.add(entry.loc);
  return entries.map(entry => entry.loc).filter(url => picked.has(url));
}

/** Parses the script's arguments: --all, --since=YYYY-MM-DD, and page paths. */
export function parseIndexNowArgs(argv, now = new Date()) {
  const options = { all: false, since: '', paths: [] };
  for (const arg of argv) {
    if (arg === '--all') options.all = true;
    else if (arg.startsWith('--since=')) options.since = arg.slice('--since='.length);
    else if (arg.startsWith('--')) throw new Error('Unknown option ' + arg);
    else options.paths.push(arg);
  }
  // Default: pages dated in the last three days, which covers a daily run that skipped a day.
  if (!options.all && !options.since && !options.paths.length) options.since = daysBefore(now, 3);
  return options;
}
