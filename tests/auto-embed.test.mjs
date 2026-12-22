import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseTitle, parseFeed, matchPart, embed } from '../scripts/auto-embed-youtube.mjs';
import { collectUrls, payload } from '../scripts/indexnow.mjs';

const repo = new URL('..', import.meta.url).pathname;
const content = (n) => JSON.parse(readFileSync(join(repo, `src/content/episodes/ep-${n}.json`), 'utf8'));
const EP19 = ['FioQCDSvzGg', 'qIvs1olDPTc'];
const EP18 = ['ReS7vIQRWmU', '8t7ojKRikzw'];
const T19 = content('19').parts.map((p) => p.title);
const T18 = content('18').parts.map((p) => p.title);
const EP19_URL = 'https://chillwithr2.com/episodes/ep-19-who-gets-the-cheapest-tokens/';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const entry = ({ id, title, short = false }) => `<entry><id>yt:video:${id}</id><yt:videoId>${id}</yt:videoId><title>${esc(title)}</title><link rel="alternate" href="https://www.youtube.com/${short ? 'shorts/' : 'watch?v='}${id}"/><media:group><media:title>${esc(title)}</media:title></media:group></entry>`;
const feed = (entries) => `<?xml version="1.0"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">${entries.map(entry).join('')}</feed>`;
// The public feed as it looks after Ep 18 and Ep 19 went up, plus a Short and an older legacy title.
const LIVE = [
  { id: EP19[1], title: `${T19[1]} | Episode 19` },
  { id: EP19[0], title: `${T19[0]} | Episode 19` },
  { id: 'ShortAAAAAA', title: `${T19[1]} | Episode 19`, short: true },
  { id: EP18[1], title: `${T18[1]} | Episode 18` },
  { id: EP18[0], title: `${T18[0]} | Episode 18` },
  { id: content('17').youtube_id, title: 'Ep 17: Double down or sit out?' },
];

// A throwaway repo root with the real content files and overrides.
function fixture(mutate = () => {}) {
  const root = mkdtempSync(join(tmpdir(), 'cr2-embed-'));
  mkdirSync(join(root, 'scripts')); mkdirSync(join(root, 'src/content/episodes'), { recursive: true });
  copyFileSync(join(repo, 'scripts/episode-overrides.json'), join(root, 'scripts/episode-overrides.json'));
  for (const f of readdirSync(join(repo, 'src/content/episodes')).filter((f) => f.endsWith('.json'))) copyFileSync(join(repo, 'src/content/episodes', f), join(root, 'src/content/episodes', f));
  const paths = { ov: join(root, 'scripts/episode-overrides.json'), ep: (n) => join(root, `src/content/episodes/ep-${n}.json`) };
  const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
  const write = (p, d) => writeFileSync(p, JSON.stringify(d, null, 2) + '\n');
  mutate({ paths, read, write });
  return { root, paths, read, raw: (p) => readFileSync(p, 'utf8') };
}
const dropIds = (n, parts) => ({ paths, read, write }) => {
  const c = read(paths.ep(n)); for (const i of parts) delete c.parts[i].youtube_id; write(paths.ep(n), c);
  const o = read(paths.ov); for (const i of parts) delete o.episodes[n].parts[String(i + 1)]; write(paths.ov, o);
};
const run = (fx, entries) => embed({ root: fx.root, videos: parseFeed(feed(entries)), today: '2026-12-12' });

test('parseTitle reads the new suffix, explicit parts and the legacy prefix', () => {
  assert.deepEqual(parseTitle('CPI, the Fed and attention | Episode 19'), { num: '19', part: undefined, stem: 'CPI, the Fed and attention' });
  assert.deepEqual(parseTitle('Mosh V1 walkthrough | Episode 19 Part 2'), { num: '19', part: 2, stem: 'Mosh V1 walkthrough' });
  assert.deepEqual(parseTitle('Mosh V1 walkthrough | Episode 19, Part 2'), { num: '19', part: 2, stem: 'Mosh V1 walkthrough' });
  assert.deepEqual(parseTitle('Mosh V1 walkthrough | Ep 7 Pt 3'), { num: '07', part: 3, stem: 'Mosh V1 walkthrough' });
  assert.deepEqual(parseTitle('Ep 17: Double down or sit out?'), { num: '17', part: undefined, stem: 'Double down or sit out?' });
  assert.equal(parseTitle('Who gets the cheapest tokens on Mosh V1?'), null);
  assert.equal(parseTitle('Episode 19 recap'), null);
});

test('parseFeed decodes entities and flags Shorts', () => {
  const v = parseFeed(feed([{ id: 'abcdefghijk', title: "Devil's advocate & more | Episode 20" }, { id: 'ShortAAAAAA', title: 'x | Episode 20', short: true }]));
  assert.equal(v[0].stem, "Devil's advocate & more");
  assert.equal(v[0].short, false);
  assert.equal(v[1].short, true);
});

test('matchPart uses exact titles, explicit parts, and refuses to guess', () => {
  const parts = content('19').parts;
  assert.deepEqual(matchPart(parts, { stem: T19[1].toUpperCase().replace(/ /g, '  ') }), { index: 1 });
  assert.deepEqual(matchPart(parts, { stem: 'anything', part: 2 }), { index: 1 });
  assert.match(matchPart(parts, { stem: T19[1], part: 1 }).reason, /says Part 1/);
  assert.match(matchPart(parts, { stem: 'anything', part: 3 }).reason, /has 2 parts/);
  assert.match(matchPart(parts, { stem: 'Something else entirely' }).reason, /no single part/);
  assert.deepEqual(matchPart(parts, { stem: 'Recap Part 2' }), { index: 1 });
});

test('the live feed changes nothing: Ep 18 and Ep 19 already have their IDs', () => {
  const fx = fixture();
  const before = [fx.raw(fx.paths.ov), fx.raw(fx.paths.ep('18')), fx.raw(fx.paths.ep('19'))];
  const r = run(fx, LIVE);
  assert.equal(r.changed, false);
  assert.deepEqual(r.urls, []);
  assert.deepEqual([fx.raw(fx.paths.ov), fx.raw(fx.paths.ep('18')), fx.raw(fx.paths.ep('19'))], before);
});

test('with both Ep 19 part IDs removed, the feed restores exactly those IDs to the right parts', () => {
  const fx = fixture(dropIds('19', [0, 1]));
  const r = run(fx, LIVE);
  assert.equal(r.changed, true);
  const c = fx.read(fx.paths.ep('19'));
  assert.deepEqual(c.parts.map((p) => p.youtube_id), EP19);
  assert.equal(c.updated, '2026-12-12');
  assert.deepEqual(Object.values(fx.read(fx.paths.ov).episodes['19'].parts).map((p) => p.youtube_id), EP19);
  assert.equal(r.message, 'Add YouTube players for Ep 19 Part 1, Part 2');
  assert.deepEqual(r.urls, [EP19_URL, 'https://chillwithr2.com/episodes/', 'https://chillwithr2.com/']);
  assert.ok(!c.parts.some((p) => p.youtube_id === 'ShortAAAAAA'));
});

test('Shorts are never embedded, even with a matching part title', () => {
  const fx = fixture(dropIds('19', [1]));
  const r = run(fx, [{ id: 'ShortAAAAAA', title: `${T19[1]} | Episode 19`, short: true }]);
  assert.equal(r.changed, false);
  assert.match(r.skipped.join('\n'), /is a Short/);
});

test('two videos claiming the same part are skipped, the other part still fills', () => {
  const fx = fixture(dropIds('19', [0, 1]));
  const r = run(fx, [{ id: 'DupAAAAAAAA', title: `${T19[0]} | Episode 19` }, { id: 'DupBBBBBBBB', title: `${T19[0]} | Episode 19` }, { id: EP19[1], title: `${T19[1]} | Episode 19` }]);
  const c = fx.read(fx.paths.ep('19'));
  assert.equal(c.parts[0].youtube_id, undefined);
  assert.equal(c.parts[1].youtube_id, EP19[1]);
  assert.match(r.skipped.join('\n'), /Part 1: ambiguous/);
});

test('an explicit Part N suffix fills that part even with a new title', () => {
  const fx = fixture(dropIds('19', [1]));
  const r = run(fx, [{ id: EP19[1], title: 'Who gets the cheapest tokens on Mosh V1? | Episode 19 Part 2' }]);
  assert.equal(r.changed, true);
  assert.equal(fx.read(fx.paths.ep('19')).parts[1].youtube_id, EP19[1]);
});

test('a title that matches nothing on a split page is skipped, not guessed', () => {
  const fx = fixture(dropIds('19', [0, 1]));
  const r = run(fx, [{ id: EP19[0], title: 'What CPI and the Fed meant for crypto in 2026 | Episode 19' }]);
  assert.equal(r.changed, false);
  assert.match(r.skipped.join('\n'), /no single part/);
});

test('never overwrites a part ID that is already on the page', () => {
  const fx = fixture();
  const before = fx.raw(fx.paths.ep('19'));
  const r = run(fx, [{ id: 'NewIdAAAAAA', title: `${T19[0]} | Episode 19` }]);
  assert.equal(r.changed, false);
  assert.equal(fx.raw(fx.paths.ep('19')), before);
  assert.match(r.skipped.join('\n'), /page already has FioQCDSvzGg, feed has NewIdAAAAAA, did not overwrite/);
});

test('an override that disagrees with the feed is not resolved by guessing', () => {
  const fx = fixture(({ paths, read, write }) => {
    const c = read(paths.ep('19')); delete c.parts[0].youtube_id; write(paths.ep('19'), c);
    const o = read(paths.ov); o.episodes['19'].parts['1'].youtube_id = 'OtherIdAAAA'; write(paths.ov, o);
  });
  const r = run(fx, LIVE);
  assert.equal(r.changed, false);
  assert.match(r.skipped.join('\n'), /override OtherIdAAAA and feed FioQCDSvzGg disagree/);
});

test('an ID already used on another page is never reused', () => {
  const fx = fixture(dropIds('19', [0]));
  const r = run(fx, [{ id: EP18[0], title: `${T19[0]} | Episode 19` }]);
  assert.equal(r.changed, false);
  assert.match(r.skipped.join('\n'), /already used on Ep 18 Part 1/);
});

test('legacy single-video pages still fill from "Ep NN:" titles', () => {
  const id = content('17').youtube_id;
  const fx = fixture(({ paths, read, write }) => {
    const c = read(paths.ep('17')); delete c.youtube_id; write(paths.ep('17'), c);
    const o = read(paths.ov); delete o.episodes['17'].youtube_id; write(paths.ov, o);
  });
  const r = run(fx, LIVE);
  assert.equal(fx.read(fx.paths.ep('17')).youtube_id, id);
  assert.equal(fx.read(fx.paths.ov).episodes['17'].youtube_id, id);
  assert.equal(r.message, 'Add YouTube player for Ep 17');
});

test('a "Part N" video for a page that is not split is skipped', () => {
  const fx = fixture(({ paths, read, write }) => {
    const c = read(paths.ep('17')); delete c.youtube_id; write(paths.ep('17'), c);
    const o = read(paths.ov); delete o.episodes['17'].youtube_id; write(paths.ov, o);
  });
  const r = run(fx, [{ id: 'PartTwoAAAA', title: 'Second half | Episode 17 Part 2' }]);
  assert.equal(r.changed, false);
  assert.match(r.skipped.join('\n'), /page is not split/);
});

test('CLI writes a multi-line urls output with a random delimiter, and IndexNow takes them all', () => {
  const fx = fixture(dropIds('19', [0, 1]));
  const feedFile = join(fx.root, 'feed.xml'); writeFileSync(feedFile, feed(LIVE));
  const out = join(fx.root, 'gh-output'); writeFileSync(out, '');
  const r = spawnSync(process.execPath, [join(repo, 'scripts/auto-embed-youtube.mjs')], { encoding: 'utf8', env: { ...process.env, AUTO_EMBED_ROOT: fx.root, AUTO_EMBED_FEED_FILE: feedFile, AUTO_EMBED_DATE: '2026-12-12', GITHUB_OUTPUT: out } });
  assert.equal(r.status, 0, r.stderr);
  const text = readFileSync(out, 'utf8');
  assert.match(text, /^changed=true$/m);
  assert.match(text, /^message=Add YouTube players for Ep 19 Part 1, Part 2$/m);
  const m = text.match(/^urls<<(EOF_[0-9a-f]{16})\n([\s\S]*?)\n\1$/m);
  assert.ok(m, text);
  const urls = m[2];
  assert.equal(urls.split('\n').length, 3);
  // The workflow hands the whole block to indexnow.mjs; every URL must survive, once.
  assert.deepEqual(collectUrls([urls]), [EP19_URL, 'https://chillwithr2.com/episodes/', 'https://chillwithr2.com/']);
  assert.deepEqual(collectUrls(urls.split('\n')), collectUrls([urls]));
  assert.equal(payload(collectUrls([urls])).urlList.length, 3);
});

test('IndexNow drops other hosts and duplicates', () => {
  assert.deepEqual(collectUrls(['https://chillwithr2.com/a/\nhttps://evil.example/x https://chillwithr2.com/a/', 'https://chillwithr2.com.evil/x', 'https://chillwithr2.com/']), ['https://chillwithr2.com/a/', 'https://chillwithr2.com/']);
});

test('auto-embed.yml passes URLs via env to the deploy workflow, rebases before push and retries', () => {
  const wf = readFileSync(join(repo, '.github/workflows/auto-embed.yml'), 'utf8');
  const runLines = wf.split('\n').filter((l) => !/^\s*(URLS|MESSAGE):/.test(l)).join('\n');
  assert.doesNotMatch(runLines, /\$\{\{\s*steps\.embed\.outputs\.(urls|message)\s*\}\}/);
  assert.match(wf, /URLS: \$\{\{ steps\.embed\.outputs\.urls \}\}/);
  assert.match(wf, /-f indexnow_urls="\$URLS"/);
  assert.match(wf, /git fetch origin main\n\s+if ! git rebase origin\/main/);
  assert.match(wf, /for attempt in 1 2 3 4 5/);
  assert.match(wf, /fetch-depth: 0/);
  assert.doesNotMatch(wf, new RegExp([['buch', 'arest'], ['rom', 'ania']].map((p) => p.join('')).join('|'), 'i'));
});

test('every workflow file has a .yml extension (the malformed duplicate is gone)', () => {
  const files = readdirSync(join(repo, '.github/workflows'));
  assert.deepEqual(files.sort(), ['astro.yml', 'auto-embed.yml']);
});
