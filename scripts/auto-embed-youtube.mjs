#!/usr/bin/env node
// Hourly (and workflow_dispatch) helper: read the public @chillwithr2official
// feed and fill youtube_id only on episode pages (or parts of split pages) that
// do not already have one.
//
// Titles it understands:
//   "<part title> | Episode 19"              (current format, one video per part)
//   "<title> | Episode 19 Part 2"            (also "| Episode 19, Part 2", "| Ep 19 Part 2")
//   "Ep 19: <title>"                          (legacy prefix)
// On a split page a video is matched to a part by an explicit "Part N" in the
// suffix and/or by its title being exactly the part title (case, spacing and
// curly quotes ignored). A "Part N" inside the title text is only a fallback
// when nothing else matches. If those signals disagree, or nothing matches,
// the video is skipped.
//
// The ID is stored in scripts/episode-overrides.json (per part for split pages)
// and written into the already-synced src/content/episodes/ep-NN.json, which
// also gets "updated" set to today's UTC date. This script does not run
// sync-episodes.mjs: that needs the local drafts and redaction list, which are
// not in this repo.
//
// Rules: never invent or overwrite an ID. Skip when the episode has no page,
// two videos claim the same slot, an override and the page or feed disagree,
// the page already has a different ID, the ID is already used by another page
// or part, or the video is a Short. If nothing changed, exit 0 without writing.
//
// Test hooks: AUTO_EMBED_FEED_FILE (read the feed from a file), AUTO_EMBED_ROOT
// (repo root holding scripts/episode-overrides.json and src/content/episodes),
// AUTO_EMBED_DATE (the "updated" date).
import { readFileSync, writeFileSync, existsSync, appendFileSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomBytes } from 'node:crypto';

export const FEED = 'https://www.youtube.com/feeds/videos.xml?channel_id=UC1VT4PB26zdQKBABUG6DdWw';
export const HOST = 'https://chillwithr2.com';
const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const UA = 'chillwithr2-auto-embed/2.0 (+https://chillwithr2.com)';
const LEGACY = /^Ep\.?\s*(\d{1,3})\s*:\s*/i;
const SUFFIX = /\s*\|\s*(?:Episode|Ep\.?)\s*(\d{1,3})(?:\s*[,|:]?\s*(?:Part|Pt\.?)\s*(\d{1,2}))?\s*$/i;
const PART_HINT = /\b(?:Part|Pt\.?)\s*(\d{1,2})\b/gi;

export const pad = (n) => String(Number(n)).padStart(2, '0');
export const norm = (s) => String(s ?? '').normalize('NFKC')
  .replace(/[‘’‛′]/g, "'").replace(/[“”″]/g, '"')
  .replace(/\s+/g, ' ').trim().toLowerCase();
const xmlUnescape = (s) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&');
export const existingId = (obj) => {
  const id = obj?.youtube_id ?? obj?.youtubeId;
  if (id == null || id === '') return undefined;
  return String(id);
};
export const episodeUrl = (num, slug) => {
  const rest = slug.startsWith(`ep-${num}-`) ? slug.slice(`ep-${num}-`.length) : slug;
  return `${HOST}/episodes/ep-${num}-${rest}/`;
};

// "<stem> | Episode NN [Part N]" or "Ep NN: <stem>". Returns null for anything else.
export function parseTitle(title) {
  const t = String(title ?? '').trim();
  const s = t.match(SUFFIX);
  if (s) return { num: pad(s[1]), part: s[2] ? Number(s[2]) : undefined, stem: t.slice(0, s.index).trim() };
  const l = t.match(LEGACY);
  if (l) return { num: pad(l[1]), part: undefined, stem: t.slice(l[0].length).trim() };
  return null;
}

// Every <entry> in the Atom feed as { id, title, num, part, stem, short }.
export function parseFeed(xml) {
  const videos = [];
  for (const match of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const entry = match[1];
    const id = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1]?.trim();
    const rawTitle = entry.match(/<media:title>([^<]*)<\/media:title>/)?.[1] ?? entry.match(/<title>([^<]*)<\/title>/)?.[1];
    if (!id || !rawTitle) continue;
    if (!YT_ID.test(id)) { console.warn(`! skipped a feed entry whose video id is not 11 characters: ${id}`); continue; }
    const link = entry.match(/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/)?.[1] ?? '';
    const title = xmlUnescape(rawTitle).trim();
    const parsed = parseTitle(title);
    videos.push({ id, title, short: link.includes('/shorts/'), ...(parsed ?? { num: undefined }) });
  }
  return videos;
}

// Which part (0-based) a video belongs to, or a reason string when it cannot be decided without guessing.
export function matchPart(parts, video) {
  const byTitle = parts.flatMap((p, i) => (norm(p.title) === norm(video.stem) ? [i] : []));
  if (byTitle.length > 1) return { reason: 'its title matches more than one part' };
  const explicit = video.part !== undefined ? video.part - 1 : undefined;
  if (explicit !== undefined && (explicit < 0 || explicit >= parts.length)) return { reason: `it says Part ${video.part} but the page has ${parts.length} parts` };
  if (explicit !== undefined && byTitle.length === 1 && byTitle[0] !== explicit) return { reason: `it says Part ${video.part} but its title is the title of ${parts[byTitle[0]].label ?? `part ${byTitle[0] + 1}`}` };
  if (explicit !== undefined) return { index: explicit };
  if (byTitle.length === 1) return { index: byTitle[0] };
  const hints = [...new Set([...video.stem.matchAll(PART_HINT)].map((m) => Number(m[1]) - 1))];
  if (hints.length === 1 && hints[0] >= 0 && hints[0] < parts.length) return { index: hints[0] };
  return { reason: 'it matches no single part' };
}

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const writeJson = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2) + '\n');

// Plan and apply. Pure apart from reading/writing files under root.
export function embed({ root, videos, today }) {
  const overridesPath = join(root, 'scripts/episode-overrides.json');
  const contentDir = join(root, 'src/content/episodes');
  const overrides = readJson(overridesPath);
  overrides.episodes ??= {};
  const added = [];
  const skipped = [];

  // Every ID already on file anywhere: never put one ID on two pages or parts.
  const usedIds = new Map();
  for (const f of readdirSync(contentDir).filter((f) => /^ep-\d{2}\.json$/.test(f))) {
    const c = readJson(join(contentDir, f));
    const n = f.slice(3, 5);
    if (existingId(c)) usedIds.set(existingId(c), `Ep ${n}`);
    (Array.isArray(c.parts) ? c.parts : []).forEach((p, i) => { if (existingId(p)) usedIds.set(existingId(p), `Ep ${n} ${p.label ?? `part ${i + 1}`}`); });
  }

  const byEpisode = new Map();
  for (const v of videos) {
    if (!v.num) continue;
    if (v.short) { skipped.push(`Ep ${v.num}: "${v.title}" (${v.id}) is a Short, never embedded`); continue; }
    const list = byEpisode.get(v.num) ?? [];
    if (!list.some((x) => x.id === v.id)) list.push(v);
    byEpisode.set(v.num, list);
  }

  for (const [num, list] of [...byEpisode.entries()].sort((a, b) => Number(a[0]) - Number(b[0]))) {
    const contentPath = join(contentDir, `ep-${num}.json`);
    if (!existsSync(contentPath)) { skipped.push(`Ep ${num}: no episode page in the repo yet, left the feed ID unused`); continue; }
    const content = readJson(contentPath);
    const url = content.slug ? episodeUrl(num, content.slug) : undefined;
    const ov = overrides.episodes[num] ?? {};
    let touched = false;

    if (Array.isArray(content.parts)) {
      const claims = new Map();
      for (const v of list) {
        const m = matchPart(content.parts, v);
        if (m.index === undefined) { skipped.push(`Ep ${num}: "${v.title}" (${v.id}) skipped because ${m.reason}, did not guess`); continue; }
        claims.set(m.index, [...(claims.get(m.index) ?? []), v]);
      }
      for (const [idx, vids] of [...claims.entries()].sort((a, b) => a[0] - b[0])) {
        const part = content.parts[idx];
        const label = part.label ?? `Part ${idx + 1}`;
        const ids = [...new Set(vids.map((v) => v.id))];
        if (ids.length > 1) { skipped.push(`Ep ${num} ${label}: ambiguous feed videos (${ids.join(', ')}), did not guess`); continue; }
        const id = ids[0];
        const pageId = existingId(part);
        const ovPart = Array.isArray(ov.parts) ? ov.parts[idx] : ov.parts?.[String(idx + 1)];
        const ovId = existingId(ovPart);
        if (pageId) { if (pageId !== id) skipped.push(`Ep ${num} ${label}: page already has ${pageId}, feed has ${id}, did not overwrite`); continue; }
        if (ovId && ovId !== id) { skipped.push(`Ep ${num} ${label}: override ${ovId} and feed ${id} disagree, did not guess`); continue; }
        if (usedIds.has(id)) { skipped.push(`Ep ${num} ${label}: ${id} is already used on ${usedIds.get(id)}, did not reuse`); continue; }
        part.youtube_id = id; delete part.youtubeId;
        usedIds.set(id, `Ep ${num} ${label}`);
        overrides.episodes[num] ??= {};
        const o = overrides.episodes[num];
        if (Array.isArray(o.parts)) { o.parts[idx] = { ...(o.parts[idx] ?? {}), youtube_id: id }; }
        else { o.parts ??= {}; o.parts[String(idx + 1)] = { ...(o.parts[String(idx + 1)] ?? {}), youtube_id: id }; }
        added.push({ num, id, part: label, url });
        touched = true;
      }
    } else {
      const feedIds = [...new Set(list.map((v) => v.id))];
      const pageId = existingId(content);
      const ovId = existingId(ov);
      if (list.some((v) => v.part !== undefined)) { skipped.push(`Ep ${num}: feed video says Part ${list.find((v) => v.part !== undefined).part} but the page is not split, did not guess`); continue; }
      if (feedIds.length > 1) { skipped.push(`Ep ${num}: ambiguous feed titles (${feedIds.join(', ')}), did not guess`); continue; }
      if (pageId && ovId && pageId !== ovId) { skipped.push(`Ep ${num}: override ${ovId} and page ${pageId} disagree, left both alone`); continue; }
      const feedId = feedIds[0];
      if (pageId) { if (feedId !== pageId) skipped.push(`Ep ${num}: page already has ${pageId}, feed has ${feedId}, did not overwrite`); continue; }
      if (ovId && ovId !== feedId) { skipped.push(`Ep ${num}: override ${ovId} and feed ${feedId} disagree, did not guess`); continue; }
      if (usedIds.has(feedId)) { skipped.push(`Ep ${num}: ${feedId} is already used on ${usedIds.get(feedId)}, did not reuse`); continue; }
      overrides.episodes[num] ??= {};
      overrides.episodes[num].youtube_id = feedId;
      delete overrides.episodes[num].youtubeId;
      content.youtube_id = feedId; delete content.youtubeId;
      usedIds.set(feedId, `Ep ${num}`);
      added.push({ num, id: feedId, url });
      touched = true;
    }

    if (touched) {
      content.updated = today;
      writeJson(contentPath, content);
      if (!url) skipped.push(`Ep ${num}: wrote the ID but the page has no slug, IndexNow URL omitted`);
    }
  }

  if (added.length) writeJson(overridesPath, overrides);

  // Commit message lists episodes and parts, e.g. "Add YouTube players for Ep 20 Part 1, Part 2".
  const groups = new Map();
  for (const a of added) groups.set(a.num, [...(groups.get(a.num) ?? []), a.part].filter(Boolean));
  const message = added.length
    ? `Add YouTube player${added.length > 1 ? 's' : ''} for ${[...groups].map(([n, parts]) => `Ep ${n}${parts.length ? ` ${parts.join(', ')}` : ''}`).join('; ')}`
    : 'No new YouTube IDs';
  // The episode pages plus the two pages whose replay links change when an ID lands.
  const urls = added.length ? [...new Set([...added.map((a) => a.url).filter(Boolean), `${HOST}/episodes/`, `${HOST}/`])] : [];
  return { added, skipped, message, urls, changed: added.length > 0 };
}

export function writeGithubOutput(path, { changed, message, urls }) {
  const delim = `EOF_${randomBytes(8).toString('hex')}`;
  appendFileSync(path, `changed=${changed}\n`);
  appendFileSync(path, `message=${message.replace(/[\r\n]+/g, ' ')}\n`);
  if (urls.length) appendFileSync(path, `urls<<${delim}\n${urls.join('\n')}\n${delim}\n`);
}

async function main() {
  const root = process.env.AUTO_EMBED_ROOT ?? resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const today = process.env.AUTO_EMBED_DATE ?? new Date().toISOString().slice(0, 10);
  let xml;
  if (process.env.AUTO_EMBED_FEED_FILE) xml = readFileSync(process.env.AUTO_EMBED_FEED_FILE, 'utf8');
  else {
    const res = await fetch(FEED, { headers: { 'user-agent': UA, accept: 'application/atom+xml, application/xml, text/xml' } });
    if (!res.ok) { console.error(`YouTube feed failed: HTTP ${res.status}`); process.exit(1); }
    xml = await res.text();
  }
  if (!xml.includes('<entry>')) { console.error('YouTube feed did not contain any entries.'); process.exit(1); }
  const result = embed({ root, videos: parseFeed(xml), today });
  for (const line of result.skipped) console.warn(`! ${line}`);
  if (!result.changed) console.log('No new YouTube IDs. Nothing changed.');
  for (const a of result.added) console.log(`Added YouTube player for Ep ${a.num}${a.part ? ` ${a.part}` : ''}: ${a.id}${a.url ? ` -> ${a.url}` : ''}`);
  if (process.env.GITHUB_OUTPUT) writeGithubOutput(process.env.GITHUB_OUTPUT, result);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
