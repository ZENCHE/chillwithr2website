#!/usr/bin/env node
// Ping IndexNow for live chillwithr2.com URLs.
// Usage: node scripts/indexnow.mjs <url> [url...]   or   node scripts/indexnow.mjs --all
//        node scripts/indexnow.mjs --dist [dir] [--since YYYY-MM-DD]
// --dist reads the local build (default dist/) after npm run build: every page in sitemap-pages.xml
// (episodes, guests, topics and published guides; drafts are never in it) plus video locs. With --since,
// only pages whose lastmod is on or after that date are sent; /episodes/ and / are always included.
// Arguments may also hold several URLs separated by newlines or spaces (as a
// multi-line GitHub Actions output does), and URLs can be piped in on stdin with
// "-". Only https://chillwithr2.com URLs are sent, each once, in one request.
// --all walks the live sitemap index and every child map except image sitemaps, so /episodes/ (in sitemap-pages) and video locs (in sitemap-videos) are included.
import { resolve, join } from 'node:path';
import { readFileSync, existsSync } from 'node:fs';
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

// URLs from a local build. Image sitemaps are skipped, as with --all.
export function distUrls(dir = 'dist', since) {
  const read = (f) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8') : '');
  const pages = sitemapEntries(read('sitemap-pages.xml'));
  if (!pages.length) throw new Error(`no sitemap-pages.xml in ${dir}; run npm run build first`);
  const videos = sitemapEntries(read('sitemap-videos.xml'));
  const fresh = (e) => !since || !e.lastmod || e.lastmod >= since;
  return withCore([...pages.filter(fresh), ...(since ? [] : videos)].map((e) => e.loc));
}

export const payload = (urls) => ({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList: urls });

async function main() {
  let args = process.argv.slice(2);
  if (args[0] === '--all') {
    const idx = await (await fetch(`https://${HOST}/sitemap.xml?v=${Date.now()}`)).text();
    const maps = [...idx.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    args = [];
    for (const m of maps) {
      if (!m.endsWith('.xml')) { args.push(m); continue; }
      if (m.includes('image')) continue;
      const x = await (await fetch(m)).text();
      args.push(...[...x.matchAll(/<loc>([^<]+)<\/loc>/g)].map((r) => r[1]));
    }
    args = withCore(args);
  } else if (args[0] === '--dist') {
    const rest = args.slice(1);
    const sinceAt = rest.indexOf('--since');
    const since = sinceAt >= 0 ? rest[sinceAt + 1] : undefined;
    if (since !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(since)) { console.error('--since needs a YYYY-MM-DD date'); process.exit(1); }
    const dir = rest.find((a, i) => !a.startsWith('--') && (sinceAt < 0 || i !== sinceAt + 1)) ?? 'dist';
    args = distUrls(dir, since);
  } else if (args.includes('-')) {
    let stdin = '';
    for await (const chunk of process.stdin) stdin += chunk;
    args = [...args.filter((a) => a !== '-'), stdin];
  }
  const urls = collectUrls(args);
  if (!urls.length) { console.error('no urls'); process.exit(1); }
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload(urls)),
  });
  console.log('IndexNow', res.status, urls.length, 'urls');
  if (res.status >= 300) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
