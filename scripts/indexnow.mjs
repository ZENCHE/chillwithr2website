#!/usr/bin/env node
// Ping IndexNow for live chillwithr2.com URLs.
// Usage: node scripts/indexnow.mjs <url> [url...]   or   node scripts/indexnow.mjs --all
//        node scripts/indexnow.mjs --dist [dir] [--since YYYY-MM-DD | --changed-from <sitemap file or URL>] [--out file]
// --dist reads the local build (default dist/) after npm run build: every page in sitemap-pages.xml
// (episodes, guests, topics and published guides; drafts are never in it) plus video locs.
//   --since          only pages whose sitemap lastmod is on or after that date. Guest and topic
//                    hubs carry their own publication and edit dates (pageDates, each hub's updated
//                    date and the guides linked from them), so new hubs and newly published guides
//                    are included even when their episodes are older.
//   --changed-from   only pages that are new or whose lastmod changed compared with a previous
//                    sitemap-pages.xml (the live one, fetched before deploy). An empty or missing
//                    previous sitemap means everything is new, so the whole build is sent.
//   --out            write the URL list to a file (one per line) instead of sending it.
//   --include        extra URLs (space or newline separated) merged into the list, e.g. the episode
//                    pages auto-embed changed, so they go in this one request and never twice.
// Every option is validated before anything is read, fetched, written or sent: a missing, blank
// or option-like value ("--out", "--out ''", "--out --since") exits 1 and submits nothing.
// /episodes/ and / are always included. Used by .github/workflows/astro.yml after each deploy.
// Arguments may also hold several URLs separated by newlines or spaces (as a
// multi-line GitHub Actions output does), and URLs can be piped in on stdin with
// "-". Only https://chillwithr2.com URLs are sent, each once, in one request.
// --all walks the live sitemap index and every child map except image sitemaps, so /episodes/ (in sitemap-pages) and video locs (in sitemap-videos) are included.
import { resolve, join } from 'node:path';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const KEY = '3e4c5db17dff8b188f44eefc396f3658';
export const HOST = 'chillwithr2.com';

// Split every argument on whitespace, keep only this site's https URLs, de-duplicate, keep order.
export function collectUrls(values) {
  const all = values.flatMap((v) => String(v ?? '').split(/\s+/)).map((s) => s.trim()).filter(Boolean);
  return [...new Set(all)].filter((u) => u === `https://${HOST}` || u.startsWith(`https://${HOST}/`));
}

// <url> entries of a sitemap, with lastmod when present.
export function sitemapEntries(xml) {
  return [...String(xml).matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => ({
    loc: (m[1].match(/<loc>([^<]+)<\/loc>/) ?? [])[1],
    lastmod: (m[1].match(/<lastmod>([^<]+)<\/lastmod>/) ?? [])[1],
  })).filter((e) => e.loc);
}

// The archive and the homepage list every episode, so they are always pinged with any batch.
export const ALWAYS = [`https://${HOST}/episodes/`, `https://${HOST}/`];
export const withCore = (urls) => collectUrls([...urls, ...ALWAYS]);

// A real YYYY-MM-DD calendar date (2026-12-32 and 2026-02-30 are rejected).
export function isCalendarDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s))) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// Sitemap lastmod values are YYYY-MM-DD or a full W3C datetime; compare on the date.
const day = (lastmod) => String(lastmod ?? '').slice(0, 10);

// URLs from a local build. Image sitemaps are skipped, as with --all.
// opts: a YYYY-MM-DD string (same as { since }), or { since, previous } where previous is the
// text of an earlier sitemap-pages.xml; then only new pages and pages with a changed lastmod go.
export function distUrls(dir = 'dist', opts = {}, fs = { existsSync, readFileSync }) {
  const { since, previous } = typeof opts === 'string' ? { since: opts } : (opts ?? {});
  if (since !== undefined && !isCalendarDate(since)) throw new Error(`--since needs a real YYYY-MM-DD date, got "${since}"`);
  const read = (f) => (fs.existsSync(join(dir, f)) ? fs.readFileSync(join(dir, f), 'utf8') : '');
  const pages = sitemapEntries(read('sitemap-pages.xml'));
  if (!pages.length) throw new Error(`no sitemap-pages.xml in ${dir}; run npm run build first`);
  const videos = sitemapEntries(read('sitemap-videos.xml'));
  let picked = pages;
  if (since) picked = picked.filter((e) => !e.lastmod || day(e.lastmod) >= since);
  if (previous !== undefined) {
    const before = new Map(sitemapEntries(previous).map((e) => [e.loc, day(e.lastmod)]));
    // Nothing usable from before (first deploy or the fetch failed): send the whole build.
    if (before.size) picked = picked.filter((e) => !before.has(e.loc) || before.get(e.loc) !== day(e.lastmod));
  }
  const filtered = since || previous !== undefined;
  return withCore([...picked, ...(filtered ? [] : videos)].map((e) => e.loc));
}

// True when the build serves the IndexNow key file that keyLocation points at.
export const keyFileOk = (dir = 'dist') => existsSync(join(dir, `${KEY}.txt`)) && readFileSync(join(dir, `${KEY}.txt`), 'utf8').trim() === KEY;

export const payload = (urls) => ({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList: urls });
export const ENDPOINT = 'https://api.indexnow.org/indexnow';

// One POST with every URL. fetchImpl is injectable so tests can check the request without sending it.
export async function submit(urls, fetchImpl = globalThis.fetch) {
  const list = collectUrls(urls);
  if (!list.length) throw new Error('no urls');
  const res = await fetchImpl(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload(list)),
  });
  return { status: res.status, count: list.length, urls: list };
}

// Thrown for any malformed command line. Raised before any network request, file read or write.
export class CliError extends Error {}

const DIST_FLAGS = new Set(['--since', '--changed-from', '--out', '--include']);

// Options whose value is trimmed before use. Their value is normalised first and the effective value
// is what gets validated, so a padded value such as " --since " or " -x" cannot slip past the checks.
const TRIMMED_FLAGS = new Set(['--out']);

// A flag value must be a present string, not blank and not another option (so "--out --since x" fails).
function flagValue(flag, value) {
  if (value === undefined) throw new CliError(`${flag} needs a value`);
  if (typeof value !== 'string') throw new CliError(`${flag} needs a text value`);
  const effective = TRIMMED_FLAGS.has(flag) ? value.trim() : value;
  if (!effective.trim()) throw new CliError(`${flag} needs a non-empty value`);
  if (effective.startsWith('-')) throw new CliError(`${flag} needs a value, got the option "${effective}"`);
  return effective;
}

// Parse and validate the whole command line up front. Pure: no network, no filesystem.
// Returns { mode: 'all' } | { mode: 'dist', dir, since, from, out, include } | { mode: 'urls', args, stdin }.
export function parseArgs(argv) {
  const args = [...argv];
  if (!args.length) throw new CliError('no urls');
  if (args[0] === '--all') {
    if (args.length > 1) throw new CliError('--all takes no other arguments');
    return { mode: 'all' };
  }
  if (args[0] === '--dist') {
    const opts = { mode: 'dist', dir: undefined, since: undefined, from: undefined, out: undefined, include: undefined };
    const key = { '--since': 'since', '--changed-from': 'from', '--out': 'out', '--include': 'include' };
    for (let i = 1; i < args.length; i++) {
      const a = String(args[i]);
      if (DIST_FLAGS.has(a)) {
        if (opts[key[a]] !== undefined) throw new CliError(`${a} given more than once`);
        opts[key[a]] = flagValue(a, args[++i]);
      } else if (a.startsWith('-')) {
        throw new CliError(`unknown option "${a}"`);
      } else if (!a.trim()) {
        throw new CliError('the dist directory must not be blank');
      } else {
        if (opts.dir !== undefined) throw new CliError(`unexpected argument "${a}"`);
        opts.dir = a;
      }
    }
    opts.dir ??= 'dist';
    if (opts.since !== undefined && !isCalendarDate(opts.since)) throw new CliError(`--since needs a real YYYY-MM-DD date, got "${opts.since}"`);
    if (opts.include !== undefined && !collectUrls([opts.include]).length) throw new CliError(`--include needs at least one https://${HOST} URL`);
    return opts;
  }
  const unknown = args.find((a) => String(a).startsWith('-') && a !== '-');
  if (unknown) throw new CliError(`unknown option "${unknown}"`);
  return { mode: 'urls', args: args.filter((a) => a !== '-'), stdin: args.includes('-') };
}

const defaultDeps = () => ({
  fetch: (...a) => globalThis.fetch(...a),
  existsSync,
  readFileSync,
  writeFileSync,
  readStdin: async () => { let t = ''; for await (const c of process.stdin) t += c; return t; },
  log: (...a) => console.log(...a),
  warn: (...a) => console.warn(...a),
  error: (...a) => console.error(...a),
});

// The command line, with network and filesystem injectable for tests. Returns the exit code.
export async function run(argv, overrides = {}) {
  const deps = { ...defaultDeps(), ...overrides };
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (err) {
    if (err instanceof CliError) { deps.error(err.message); return 1; }
    throw err;
  }
  let urls;
  if (opts.mode === 'all') {
    const idx = await (await deps.fetch(`https://${HOST}/sitemap.xml?v=${Date.now()}`)).text();
    const maps = [...idx.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    const found = [];
    for (const m of maps) {
      if (!m.endsWith('.xml')) { found.push(m); continue; }
      if (m.includes('image')) continue;
      const x = await (await deps.fetch(m)).text();
      found.push(...[...x.matchAll(/<loc>([^<]+)<\/loc>/g)].map((r) => r[1]));
    }
    urls = withCore(found);
  } else if (opts.mode === 'dist') {
    const { dir, since, from, out, include } = opts;
    let previous;
    if (from !== undefined) {
      try {
        previous = /^https?:\/\//.test(from)
          ? await deps.fetch(from).then((r) => (r.ok ? r.text() : ''))
          : (deps.existsSync(from) ? deps.readFileSync(from, 'utf8') : '');
      } catch (err) {
        deps.warn(`could not read ${from} (${err.message}); sending the whole build`);
        previous = '';
      }
    }
    try {
      urls = distUrls(dir, { since, previous }, deps);
    } catch (err) {
      deps.error(err.message); return 1;
    }
    // Extra URLs handed over by another workflow (auto-embed), merged so they go in the same single request.
    if (include !== undefined) urls = collectUrls([...urls, include]);
    if (out !== undefined) {
      deps.writeFileSync(out, urls.join('\n') + '\n');
      deps.log(`wrote ${urls.length} urls to ${out}`);
      return 0;
    }
  } else {
    const extra = opts.stdin ? [await deps.readStdin()] : [];
    urls = collectUrls([...opts.args, ...extra]);
  }
  if (!urls.length) { deps.error('no urls'); return 1; }
  const res = await submit(urls, deps.fetch);
  deps.log('IndexNow', res.status, res.count, 'urls');
  return res.status >= 300 ? 1 : 0;
}

async function main() {
  process.exitCode = await run(process.argv.slice(2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
