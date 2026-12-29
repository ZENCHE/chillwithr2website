// Builds the real site (a few seconds each) and checks the rendered guest profiles, topic
// hubs and guides: canonicals, JSON-LD, internal links, sitemap, llms.txt, IndexNow and draft handling.
// Build 1 is the production build; its article expectations come from the statuses in
// src/content/articles, so publishing a draft never breaks these tests. The other builds swap the
// article collection for a fixture set in tests/fixtures/articles/<set>/ (CR2_ARTICLE_FIXTURES=<set>):
//   drafts-only      zero published guides, only drafts (the empty collection case)
//   one-published    one published guide and one draft
//   multi-published  two published guides and one draft
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, rmSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { episodes, guests, hosts } from '../src/data.ts';
import { pageDates } from '../src/site-config.ts';
import { normaliseHandle, guestSlug, handlesIn, toSeconds, ukSpelling } from '../src/lib/hub-utils.ts';
import { distUrls, sitemapEntries, ALWAYS, submit, payload, ENDPOINT, KEY, keyFileOk } from '../scripts/indexnow.mjs';

const repo = new URL('..', import.meta.url).pathname;
const SITE = 'https://chillwithr2.com';
// Inside the repo (node_modules is git ignored) so Astro can move assets without crossing devices.
const outRoot = join(repo, 'node_modules/.cache/cr2-hubs-test');
const OUT = join(outRoot, 'default');
const SETS = ['drafts-only', 'one-published', 'multi-published'];
const setOut = (set) => join(outRoot, set);
const FIX = setOut('one-published');
const DASH = new RegExp('[\\u2013\\u2014]');

function build(outDir, extraEnv = {}) {
  rmSync(outDir, { recursive: true, force: true });
  const env = { ...process.env, CR2_ARTICLE_FIXTURES: '', CR2_PREVIEW_DRAFTS: '', ...extraEnv };
  const r = spawnSync(process.execPath, [join(repo, 'node_modules/astro/bin/astro.mjs'), 'build', '--outDir', outDir], { cwd: repo, env, encoding: 'utf8', timeout: 180000 });
  assert.equal(r.status, 0, `astro build failed\n${r.stdout}\n${r.stderr}`);
}
before(() => {
  build(OUT);
  for (const set of SETS) build(setOut(set), { CR2_ARTICLE_FIXTURES: set });
}, { timeout: 900000 });

// Article JSON files of production or of a fixture set, split by status.
function articleSet(set) {
  const dir = set ? join(repo, 'tests/fixtures/articles', set) : join(repo, 'src/content/articles');
  const all = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));
  return { published: all.filter((a) => a.status === 'published'), drafts: all.filter((a) => a.status === 'draft') };
}
const BUILDS = [{ name: 'production', dir: OUT, ...articleSet() }, ...SETS.map((set) => ({ name: set, dir: setOut(set), ...articleSet(set) }))];

const read = (dir, path) => readFileSync(join(dir, path), 'utf8');
const html = (dir, urlPath) => read(dir, join(urlPath, 'index.html'));
const jsonld = (page) => JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const nodes = (page) => jsonld(page)['@graph'];
const ofType = (page, type) => nodes(page).filter((n) => n['@type'] === type);
const canonical = (page) => page.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
const robots = (page) => page.match(/<meta name="robots" content="([^"]+)"/)?.[1];
const hrefs = (page) => new Set([...page.matchAll(/href="([^"]+)"/g)].map((m) => m[1]));
const sitemapLocs = (dir) => sitemapEntries(read(dir, 'sitemap-pages.xml')).map((e) => e.loc);

const hostKeys = new Set(hosts.map((h) => normaliseHandle(h.handle)));
const onAir = [...new Set(episodes.flatMap((e) => handlesIn(e.guests)).filter((h) => !hostKeys.has(h)))];
const guestDirs = () => readdirSync(join(OUT, 'guests')).filter((d) => statSync(join(OUT, 'guests', d)).isDirectory());
const topicDirs = () => readdirSync(join(OUT, 'topics')).filter((d) => statSync(join(OUT, 'topics', d)).isDirectory());
const episodePath = (n) => readdirSync(join(OUT, 'episodes')).find((d) => d.startsWith(`ep-${n}-`));

function assertSeo(page, url) {
  assert.equal(canonical(page), url, `canonical for ${url}`);
  assert.match(robots(page), /^index, follow/, `robots for ${url}`);
  assert.match(page, new RegExp(`<meta property="og:url" content="${url.replace(/[.?*+^$()[\]\\|{}]/g, '\\$&')}"`));
  assert.match(page, /<meta property="og:title" content="[^"]+"/);
  assert.match(page, /<meta name="description" content="[^"]{50,}"/);
  assert.match(page, /<title>[^<]+<\/title>/);
  assert.doesNotMatch(page, DASH, `dash in ${url}`);
}

test('AC-1 one guest profile per guest on air, deduplicated, with no orphans', () => {
  const dirs = guestDirs();
  assert.equal(dirs.length, onAir.length);
  assert.deepEqual(new Set(dirs), new Set(onAir.map(guestSlug)));
  for (const h of hostKeys) assert.equal(dirs.includes(guestSlug(h)), false, 'hosts have no guest page');
  assert.equal(new Set(guests.map((g) => normaliseHandle(g.handle))).size, guests.length);
});

test('AC-1 guest profiles: canonical, Person and PodcastEpisode JSON-LD, links to every episode and the hubs', () => {
  for (const handle of onAir) {
    const slug = guestSlug(handle);
    const page = html(OUT, `guests/${slug}`);
    const url = `${SITE}/guests/${slug}/`;
    assertSeo(page, url);
    const person = ofType(page, 'Person').find((p) => p['@id'] === `${SITE}/#person-${handle}`);
    assert.ok(person, `Person node for @${handle}`);
    assert.equal(person.sameAs[0].toLowerCase(), `https://x.com/${handle}`);
    assert.equal(person.mainEntityOfPage['@id'], `${url}#webpage`);
    const profile = ofType(page, 'ProfilePage')[0];
    assert.equal(profile.mainEntity['@id'], person['@id']);
    const mine = episodes.filter((e) => handlesIn(e.guests).includes(handle));
    const eps = ofType(page, 'PodcastEpisode');
    assert.equal(eps.length, mine.length, `@${handle} episode nodes`);
    assert.deepEqual(person.subjectOf.map((s) => s['@id']).sort(), eps.map((e) => e['@id']).sort());
    const links = hrefs(page);
    for (const e of mine) assert.ok(links.has(`/episodes/${episodePath(e.number)}/`), `@${handle} links Ep ${e.number}`);
    for (const l of ['/episodes/', '/topics/', '/book/', '/partners/', '/guests/']) assert.ok(links.has(l), `@${handle} links ${l}`);
    assert.ok(existsSync(join(OUT, 'guests', slug, 'index.md')), `markdown for @${handle}`);
    // Every @id reference in the graph resolves to a node on the page.
    const ids = new Set(nodes(page).map((n) => n['@id']));
    const refs = JSON.stringify(jsonld(page)).match(/\{"@id":"[^"]+"\}/g) ?? [];
    for (const r of refs) assert.ok(ids.has(JSON.parse(r)['@id']), `${slug}: dangling ${r}`);
  }
});

test('AC-1 guest bios are only verified show note sentences and data.ts roles', () => {
  const summaries = readdirSync(join(repo, 'src/content/episodes')).filter((f) => f.endsWith('.json')).flatMap((f) => {
    const d = JSON.parse(read(repo, `src/content/episodes/${f}`));
    return [d.summary, ...(d.parts ?? []).map((p) => p.summary)];
  }).join(' ');
  const md = read(OUT, 'guests/giantherios/index.md');
  const section = md.split('## Episodes')[1].split('\n## ')[0];
  const notes = section.split('\n').filter((l) => l && !l.startsWith('#') && !l.startsWith('- ') && !l.endsWith(':'));
  const takeaways = readdirSync(join(repo, 'src/content/episodes')).filter((f) => f.endsWith('.json')).flatMap((f) => { const d = JSON.parse(read(repo, `src/content/episodes/${f}`)); return [...(d.takeaways ?? []), ...(d.parts ?? []).flatMap((p) => p.takeaways ?? [])]; });
  const listed = section.split('Takeaways from Ruto:')[1].split('\n\n')[1].split('\n').map((l) => l.replace(/^- /, ''));
  assert.ok(listed.length >= 1);
  for (const t of listed) assert.ok(takeaways.includes(t), `not a verified takeaway: ${t}`);
  assert.ok(notes.length >= 1);
  for (const n of notes) assert.ok(summaries.includes(n.trim()), `not from show notes: ${n}`);
  const justin = html(OUT, 'guests/justinbebis');
  assert.match(justin, /PERMANENT GUEST/);
  assert.match(justin, /every Thursday, 16:00 UTC/);
});

test('AC-2 topic hubs: several real episodes, CollectionPage and ItemList, links to every episode, guests, book and partners', () => {
  const dirs = topicDirs();
  assert.ok(dirs.length >= 8, `${dirs.length} topic hubs`);
  for (const slug of dirs) {
    const page = html(OUT, `topics/${slug}`);
    const url = `${SITE}/topics/${slug}/`;
    assertSeo(page, url);
    const cp = ofType(page, 'CollectionPage')[0];
    assert.ok(cp, `${slug} CollectionPage`);
    const list = ofType(page, 'ItemList')[0];
    assert.equal(cp.mainEntity['@id'], list['@id']);
    assert.ok(list.numberOfItems >= 3, `${slug} has ${list.numberOfItems} episodes`);
    assert.equal(list.itemListElement.length, list.numberOfItems);
    const links = hrefs(page);
    for (const item of list.itemListElement) {
      const path = item.url.replace(SITE, '');
      assert.match(path, /^\/episodes\/ep-\d{2}-/);
      assert.ok(links.has(path), `${slug} links ${path}`);
      assert.ok(existsSync(join(OUT, path, 'index.html')), `${path} exists`);
    }
    const guestLinks = [...links].filter((l) => /^\/guests\/[^/]+\/$/.test(l));
    assert.ok(guestLinks.length >= 1, `${slug} links guests`);
    for (const l of guestLinks) assert.ok(existsSync(join(OUT, l, 'index.html')), `${l} exists`);
    for (const l of ['/book/', '/partners/', '/episodes/']) assert.ok(links.has(l), `${slug} links ${l}`);
    const intro = page.match(/<div class="hub-prose">([\s\S]*?)<\/div>/)[1].replace(/<[^>]+>/g, ' ');
    assert.ok(intro.split(/\s+/).length >= 60, `${slug} intro is substantive`);
    assert.ok(existsSync(join(OUT, 'topics', slug, 'index.md')));
  }
});

test('AC-3 fixture sets cover zero, one and several published guides, each mixed with drafts', () => {
  const counts = BUILDS.filter((b) => b.name !== 'production').map((b) => [b.name, b.published.length, b.drafts.length]);
  assert.deepEqual(counts, [['drafts-only', 0, 2], ['one-published', 1, 1], ['multi-published', 2, 1]]);
});

// Expectations come from each build's own article statuses, never from a fixed count.
for (const b of BUILDS) {
  test(`AC-3 ${b.name}: published guides are built and indexed, drafts are not built, listed or discoverable`, () => {
    const idx = html(b.dir, 'articles');
    const locs = sitemapLocs(b.dir);
    const llms = read(b.dir, 'llms.txt'); const full = read(b.dir, 'llms-full.txt');
    const articleLocs = locs.filter((l) => l.startsWith(`${SITE}/articles/`)).sort();
    const expected = b.published.length ? [`${SITE}/articles/`, ...b.published.map((a) => `${SITE}/articles/${a.slug}/`)].sort() : [];
    assert.deepEqual(articleLocs, expected, 'article URLs in the sitemap match the published statuses');
    if (b.published.length) {
      assert.match(robots(idx), /^index, follow/);
      assert.equal(canonical(idx), `${SITE}/articles/`);
      assert.ok(existsSync(join(b.dir, 'articles/index.md')));
      assert.ok(hrefs(read(b.dir, 'index.html')).has('/articles/'), 'footer links Guides once published');
    } else {
      // The empty collection: /articles/ stays noindex, unlinked and out of every discovery file.
      assert.equal(robots(idx), 'noindex, follow');
      assert.equal(canonical(idx), undefined);
      assert.equal(existsSync(join(b.dir, 'articles/index.md')), false);
      assert.equal(llms.includes('/articles/'), false);
      for (const p of ['index.html', 'episodes/index.html', 'guests/index.html', 'topics/index.html']) assert.equal(hrefs(read(b.dir, p)).has('/articles/'), false, p);
    }
    for (const a of b.published) {
      const url = `${SITE}/articles/${a.slug}/`;
      assertSeo(html(b.dir, `articles/${a.slug}`), url);
      assert.ok(hrefs(idx).has(`/articles/${a.slug}/`), `${a.slug} listed`);
      assert.ok(llms.includes(`${url}index.md`), `${a.slug} in llms.txt`);
      assert.ok(existsSync(join(b.dir, 'articles', a.slug, 'index.md')));
      for (const g of a.guests) assert.ok(hrefs(html(b.dir, `guests/${guestSlug(g)}`)).has(`/articles/${a.slug}/`), `@${g} links ${a.slug}`);
      for (const t of a.topics) assert.ok(hrefs(html(b.dir, `topics/${t}`)).has(`/articles/${a.slug}/`), `${t} links ${a.slug}`);
    }
    for (const a of b.drafts) {
      assert.equal(existsSync(join(b.dir, 'articles', a.slug)), false, `${a.slug} must not be built`);
      for (const f of [llms, full, idx, read(b.dir, 'sitemap-pages.xml'), read(b.dir, 'index.html')]) assert.equal(f.includes(a.slug), false, `${a.slug} leaked`);
    }
  });
}

test('AC-3 a published guide renders with Article JSON-LD, attribution, the cited part\'s video and CTAs', () => {
  const slug = 'fixture-published-guide';
  const page = html(FIX, `articles/${slug}`);
  const url = `${SITE}/articles/${slug}/`;
  const art = ofType(page, 'Article')[0];
  assert.equal(art.headline, 'Who gets the cheapest tokens? Mosh V1 explained on CR2');
  assert.equal(art.datePublished, '2026-12-18');
  assert.equal(art.dateModified, '2026-12-19');
  assert.deepEqual(art.author.map((a) => a['@id']), [`${SITE}/#person-ripchillpill`, `${SITE}/#person-r2d2zen`]);
  assert.equal(art.publisher['@id'], `${SITE}/#organization`);
  assert.match(art.isBasedOn['@id'], /\/episodes\/ep-19-[^#]+#episode$/);
  assert.ok(ofType(page, 'PodcastEpisode').some((e) => e['@id'] === art.isBasedOn['@id']));
  assert.equal(art.mainEntityOfPage['@id'], `${url}#webpage`);
  assert.match(page, /By <a href="\/#hosts">Chill Pill and R2D2<\/a>, CR2/);
  // Both cited chapters (12:06 and 22:13) are in Episode 19 Part 2, so the Part 2 video is embedded, not Part 1.
  const ep19 = JSON.parse(read(repo, 'src/content/episodes/ep-19.json'));
  const part2 = ep19.parts.find((p) => p.label === 'Part 2');
  for (const t of ['12:06', '22:13']) assert.ok(part2.chapters.some((c) => toSeconds(c.time) === toSeconds(t)), `${t} is a Part 2 chapter`);
  assert.equal(part2.youtube_id, 'qIvs1olDPTc');
  assert.deepEqual([...page.matchAll(/data-yt="([^"]+)"/g)].map((m) => m[1]), ['qIvs1olDPTc']);
  assert.equal(page.includes('FioQCDSvzGg'), false, 'Part 1 video is not used');
  assert.equal(art.image[0], 'https://i.ytimg.com/vi/qIvs1olDPTc/maxresdefault.jpg');
  assert.match(page, /youtube\.com\/watch\?v=qIvs1olDPTc&amp;t=1333s/);
  const links = hrefs(page);
  for (const l of ['/book/', '/partners/', `/episodes/${episodePath('19')}/`, '/topics/mosh/', '/guests/justinbebis/', '/guests/stevenvinyl/']) assert.ok(links.has(l), `guide links ${l}`);
  assert.doesNotMatch(page, /Draft for review/);
  assert.ok(hrefs(html(FIX, `episodes/${episodePath('19')}`)).has(`/articles/${slug}/`), 'episode links the guide');
  // A single part episode guide uses the episode's own video.
  const multi = html(setOut('multi-published'), 'articles/fixture-published-ep21');
  const ep21 = JSON.parse(read(repo, 'src/content/episodes/ep-21.json'));
  assert.deepEqual([...multi.matchAll(/data-yt="([^"]+)"/g)].map((m) => m[1]), [ep21.youtube_id]);
});

test('AC-4 sitemap lists every guest and topic page with a real lastmod, and no noindex page', () => {
  const entries = sitemapEntries(read(OUT, 'sitemap-pages.xml'));
  const byLoc = new Map(entries.map((e) => [e.loc, e.lastmod]));
  const expected = [`${SITE}/guests/`, `${SITE}/topics/`, `${SITE}/episodes/`, ...guestDirs().map((d) => `${SITE}/guests/${d}/`), ...topicDirs().map((d) => `${SITE}/topics/${d}/`)];
  for (const u of expected) {
    assert.ok(byLoc.has(u), `${u} in sitemap`);
    assert.match(byLoc.get(u) ?? '', /^2026-\d{2}-\d{2}$/, `${u} lastmod`);
    assert.ok(byLoc.get(u) >= '2026-10-06' && byLoc.get(u) <= new Date().toISOString().slice(0, 10), `${u} lastmod is a real content date`);
  }
  assert.equal(new Set(entries.map((e) => e.loc)).size, entries.length, 'no duplicate sitemap URLs');
  for (const { loc } of entries) {
    const file = join(OUT, loc.replace(SITE, ''), 'index.html');
    assert.ok(existsSync(file), `${loc} is built`);
    const page = readFileSync(file, 'utf8');
    assert.match(robots(page), /^index/, `${loc} is indexable`);
    assert.equal(canonical(page), loc, `${loc} canonical`);
  }
  const llms = read(OUT, 'llms.txt');
  for (const u of expected) assert.ok(llms.includes(u), `${u} in llms.txt`);
  assert.match(read(OUT, 'llms-full.txt'), /# Robinhood Chain on Chill with R2/);
  assert.match(read(OUT, 'robots.txt'), /Sitemap: https:\/\/chillwithr2\.com\/sitemap\.xml/);
});

test('AC-4 internal links: episodes to guests and topics, home and archive to hubs and the six latest episodes', () => {
  // The recent episodes strip shows the six latest shows, so this moves on as episodes are added.
  const latestSix = episodes.map((e) => e.number).sort((a, b) => Number(b) - Number(a)).slice(0, 6);
  for (const e of episodes) {
    const dir = episodePath(e.number); if (!dir) continue;
    const links = hrefs(html(OUT, `episodes/${dir}`));
    for (const h of handlesIn(e.guests).filter((h) => !hostKeys.has(h))) assert.ok(links.has(`/guests/${guestSlug(h)}/`), `Ep ${e.number} links @${h}`);
    assert.ok([...links].some((l) => /^\/topics\/[^/]+\/$/.test(l)), `Ep ${e.number} links a topic hub`);
    for (const l of ['/episodes/', '/guests/', '/topics/', '/book/', '/partners/']) assert.ok(links.has(l), `Ep ${e.number} links ${l}`);
  }
  const home = hrefs(read(OUT, 'index.html'));
  for (const l of ['/episodes/', '/guests/', '/topics/', '/book/', '/partners/']) assert.ok(home.has(l), `home links ${l}`);
  for (const n of latestSix) assert.ok(home.has(`/episodes/${episodePath(n)}/`), `home links Ep ${n}`);
  const archive = hrefs(read(OUT, 'episodes/index.html'));
  assert.ok(archive.has('/topics/') && archive.has('/guests/'));
  for (const p of ['guests/index.html', 'topics/index.html', `topics/${topicDirs()[0]}/index.html`, 'guests/justinbebis/index.html']) {
    const l = hrefs(read(OUT, p));
    for (const n of latestSix) assert.ok(l.has(`/episodes/${episodePath(n)}/`), `${p} links Ep ${n}`);
  }
});

for (const b of BUILDS) {
  test(`AC-4 IndexNow ${b.name}: every indexable page, /episodes/ and published guides, never a draft`, () => {
    const urls = distUrls(b.dir);
    for (const u of ALWAYS) assert.ok(urls.includes(u));
    for (const loc of sitemapLocs(b.dir)) assert.ok(urls.includes(loc), loc);
    for (const d of [...guestDirs(), ...topicDirs()]) assert.ok(urls.some((u) => u.endsWith(`/${d}/`)), d);
    const articleUrls = urls.filter((u) => u.includes('/articles/')).sort();
    assert.deepEqual(articleUrls, b.published.length ? [`${SITE}/articles/`, ...b.published.map((a) => `${SITE}/articles/${a.slug}/`)].sort() : []);
    for (const a of b.drafts) assert.equal(urls.some((u) => u.includes(a.slug)), false, `${a.slug} sent`);
    assert.ok(keyFileOk(b.dir), 'the build serves the IndexNow key file');
  });
}

test('AC-4 IndexNow --since keeps new hubs and guides whose episodes are older', () => {
  const recent = distUrls(OUT, pageDates.topics);
  for (const d of guestDirs()) assert.ok(recent.includes(`${SITE}/guests/${d}/`), `guest ${d}`);
  for (const d of topicDirs()) assert.ok(recent.includes(`${SITE}/topics/${d}/`), `topic ${d}`);
  for (const u of [`${SITE}/guests/`, `${SITE}/topics/`, `${SITE}/episodes/`, `${SITE}/`]) assert.ok(recent.includes(u), u);
  assert.equal(recent.includes(`${SITE}/episodes/${episodePath('03')}/`), false, 'unchanged old episode is not resent');
  const multi = distUrls(setOut('multi-published'), '2026-12-18');
  for (const slug of ['fixture-published-guide', 'fixture-published-ep21']) assert.ok(multi.includes(`${SITE}/articles/${slug}/`), slug);
  assert.throws(() => distUrls(OUT, '2026-12-32'), /real YYYY-MM-DD/);
  assert.throws(() => distUrls(join(outRoot, 'missing')), /run npm run build/);
});

test('AC-4 IndexNow after deploy: changed pages against the live sitemap, sent in one mocked request', async () => {
  // Publishing guides: the previous live sitemap is the empty collection build.
  const previous = read(setOut('drafts-only'), 'sitemap-pages.xml');
  const next = setOut('multi-published');
  const changed = distUrls(next, { previous });
  const { published, drafts } = articleSet('multi-published');
  for (const u of [`${SITE}/articles/`, ...published.map((a) => `${SITE}/articles/${a.slug}/`), ...ALWAYS]) assert.ok(changed.includes(u), u);
  for (const a of drafts) assert.equal(changed.some((u) => u.includes(a.slug)), false);
  assert.equal(changed.includes(`${SITE}/episodes/${episodePath('03')}/`), false, 'unchanged pages are not resent');
  // First deploy of the hubs: the previous sitemap had no guest or topic pages at all.
  const oldSitemap = previous.replace(/<url><loc>https:\/\/chillwithr2\.com\/(guests|topics)\/[^<]*<\/loc>.*?<\/url>\n?/g, '');
  const hubs = distUrls(OUT, { previous: oldSitemap });
  for (const d of guestDirs()) assert.ok(hubs.includes(`${SITE}/guests/${d}/`), `new guest hub ${d}`);
  for (const d of topicDirs()) assert.ok(hubs.includes(`${SITE}/topics/${d}/`), `new topic hub ${d}`);
  for (const u of [`${SITE}/guests/`, `${SITE}/topics/`, `${SITE}/episodes/`]) assert.ok(hubs.includes(u), u);
  // No previous sitemap (fetch failed): the whole build is sent.
  assert.deepEqual(distUrls(next, { previous: '' }).sort(), distUrls(next, { since: '1970-01-01' }).sort());

  const calls = [];
  const res = await submit(hubs, async (url, init) => { calls.push({ url, init }); return { status: 202 }; });
  assert.equal(calls.length, 1, 'one request');
  assert.equal(calls[0].url, ENDPOINT);
  assert.equal(calls[0].init.method, 'POST');
  const body = JSON.parse(calls[0].init.body);
  assert.deepEqual(body, payload(hubs));
  assert.equal(body.key, KEY);
  assert.equal(body.keyLocation, `${SITE}/${KEY}.txt`);
  assert.equal(res.status, 202);
  assert.equal(res.count, hubs.length);
  await assert.rejects(() => submit(['https://example.com/'], async () => ({ status: 200 })), /no urls/);
});

test('AC-4 IndexNow CLI writes the post deploy URL list used by the workflow', () => {
  const tmp = join(outRoot, 'indexnow-cli'); mkdirSync(tmp, { recursive: true });
  writeFileSync(join(tmp, 'live.xml'), read(setOut('drafts-only'), 'sitemap-pages.xml'));
  const r = spawnSync(process.execPath, [join(repo, 'scripts/indexnow.mjs'), '--dist', setOut('one-published'), '--changed-from', join(tmp, 'live.xml'), '--out', join(tmp, 'urls.txt')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const urls = readFileSync(join(tmp, 'urls.txt'), 'utf8').trim().split('\n');
  for (const u of [`${SITE}/articles/`, `${SITE}/articles/fixture-published-guide/`, `${SITE}/episodes/`, `${SITE}/`]) assert.ok(urls.includes(u), u);
  assert.equal(urls.some((u) => u.includes('fixture-draft')), false);
  const wf = read(repo, '.github/workflows/astro.yml');
  assert.match(wf, /--changed-from live-sitemap-pages\.xml/);
  assert.match(wf, /needs: \[build, deploy\]/);
  assert.match(wf, /github\.repository == 'ZENCHE\/chillwithr2website' && github\.ref == 'refs\/heads\/main'/);
  assert.match(wf, /keyFileOk\('dist'\)/);
});

// Topic hubs a guest page credits to the guest (their own segment) and the ones it only lists
// as topics from the same episodes.
const guestTopicLinks = (slug, kind) => {
  const page = html(OUT, `guests/${slug}`);
  const list = page.match(new RegExp(`<ul class="hub-links" data-topics="${kind}">([\\s\\S]*?)</ul>`));
  return list ? [...list[1].matchAll(/href="\/topics\/([^/]+)\/"/g)].map((m) => m[1]).sort() : [];
};
const epJson = (n) => JSON.parse(read(repo, `src/content/episodes/ep-${n}.json`));
const decode = (t) => t.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const chapterTitles = (page) => [...page.matchAll(/<span class="chapter-time">[^<]*<\/span> ([^<]*)<\/a>/g)].map((m) => decode(m[1]));

test('F-02 multi guest episodes: guests are only credited with topics from their own segment', () => {
  // Ruto (Ep 21, 16:45 to 59:07): the AI trade and Mosh V1 are Justin Bebis's In the Hood segment.
  const ep21 = epJson('21');
  assert.match(ep21.summary, /In the Hood with Justin Bebis covers the AI trade, which AI model is best, the launchpad race and Mosh V1/);
  const ruto = guestTopicLinks('giantherios', 'guest');
  for (const t of ['crypto-marketing', 'young-crypto-voices']) assert.ok(ruto.includes(t), `Ruto discussed ${t}`);
  for (const t of ['ai-and-agents', 'mosh', 'macro-and-markets']) assert.equal(ruto.includes(t), false, `Ruto is not credited with ${t}`);
  assert.ok(guestTopicLinks('giantherios', 'episodes').includes('ai-and-agents'), 'AI is listed as a topic of the episode, not of Ruto');
  const rutoPage = html(OUT, 'guests/giantherios');
  const rutoChapters = chapterTitles(rutoPage);
  const inRuto = ep21.chapters.filter((c) => toSeconds(c.time) >= toSeconds('16:45') && toSeconds(c.time) < toSeconds('59:07')).map((c) => c.title);
  assert.deepEqual(rutoChapters, inRuto.map(ukSpelling));
  assert.equal(rutoChapters.some((t) => /AI|Mosh/.test(t)), false);
  assert.match(rutoPage, /Ruto’s segment/);
  assert.match(rutoPage, /Topics from episodes featuring Ruto|More topics from episodes featuring Ruto/);

  // Steven Vinyl (Ep 19 Part 2): CPI, the Fed and stablecoin inflows are the hosts in Part 1.
  const ep19 = epJson('19');
  assert.match(ep19.summary, /CPI, the Fed and stablecoin inflows in Part 1/);
  assert.deepEqual(ep19.parts.find((p) => p.label === 'Part 1').guests, []);
  const steven = guestTopicLinks('stevenvinyl', 'guest');
  for (const t of ['mosh', 'token-launches']) assert.ok(steven.includes(t), `Steven discussed ${t}`);
  for (const t of ['macro-and-markets', 'bitcoin-and-quantum']) assert.equal(steven.includes(t), false, `Steven is not credited with ${t}`);
  // Steven joins Part 2 at 1:55 (Justin Bebis joins at 0:00), so nothing before 1:55 is on his page.
  const part2 = ep19.parts.find((p) => p.label === 'Part 2').chapters;
  assert.equal(part2.find((c) => toSeconds(c.time) === 0).title, 'Justin Bebis joins the show');
  assert.equal(part2.find((c) => toSeconds(c.time) === toSeconds('1:55')).title, 'Steven Vinyl joins for his first time on CR2');
  const stevenPage = html(OUT, 'guests/stevenvinyl');
  const stevenChapters = chapterTitles(stevenPage);
  assert.equal(stevenChapters[0], 'Steven Vinyl joins for his first time on CR2');
  assert.equal(stevenChapters.includes('Justin Bebis joins the show'), false);
  const after = new Set(part2.filter((c) => toSeconds(c.time) >= toSeconds('1:55')).map((c) => ukSpelling(c.title)));
  for (const t of stevenChapters) assert.ok(after.has(t), `Steven chapter ${t} is from 1:55 on`);

  // CK (Ep 18 Part 1 from 18:37): the quantum and Satoshi discussion is that1618guy in Part 2.
  const ep18 = epJson('18');
  assert.deepEqual(ep18.parts.find((p) => p.label === 'Part 2').guests, ['@that1618guy']);
  const ck = guestTopicLinks('captaincketh', 'guest');
  for (const t of ['crypto-marketing', 'young-crypto-voices', 'ai-and-agents']) assert.ok(ck.includes(t), `CK discussed ${t}`);
  for (const t of ['bitcoin-and-quantum', 'macro-and-markets']) assert.equal(ck.includes(t), false, `CK is not credited with ${t}`);
  const ckChapters = chapterTitles(html(OUT, 'guests/captaincketh'));
  assert.equal(ckChapters[0], 'CK joins the show');
  assert.equal(ckChapters.some((t) => /quantum|Satoshi/i.test(t)), false);
  // that1618guy, who did cover it in Part 2, is credited with it.
  assert.ok(guestTopicLinks('that1618guy', 'guest').includes('bitcoin-and-quantum'));
  // The same split holds in the markdown endpoint.
  const md = read(OUT, 'guests/captaincketh/index.md');
  assert.equal(md.split('## Topics CK discussed')[1].split('##')[0].includes('bitcoin-and-quantum'), false);
});

// Own and shared chapter lists, own and shared takeaways of a guest page (HTML), and the same
// sections of its Markdown endpoint.
const chapterList = (page, kind) => { const m = page.match(new RegExp(`<details class="hub-chapters" data-chapters="${kind}">([\\s\\S]*?)</details>`, 'g')) ?? []; return m.flatMap((b) => chapterTitles(b)); };
const takeawayList = (page, label) => { const m = page.match(new RegExp(`<ul class="hub-takeaways" aria-label="${label}">([\\s\\S]*?)</ul>`, 'g')) ?? []; return m.flatMap((b) => [...b.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((x) => decode(x[1]))); };
const mdList = (md, heading) => md.split('\n' + heading + '\n\n').slice(1).flatMap((b) => b.split('\n\n')[0].split('\n').filter((l) => l.startsWith('- ')).map((l) => l.replace(/^- (\[[^\]]+\]\([^)]+\) )?/, '')));

test('F-02 shared segments: Drew and NFTboi only get what the Ep 09 notes credit to each of them', () => {
  const ep9 = epJson('09');
  assert.match(ep9.summary, /Drew explains SlopCash[\s\S]*NFTboi explains how Umia runs its token auction and uses decision markets/);
  const drew = html(OUT, 'guests/mil-itia'), nft = html(OUT, 'guests/nftboi');
  const drewMd = read(OUT, 'guests/mil-itia/index.md'), nftMd = read(OUT, 'guests/nftboi/index.md');
  const drewOwn = ['What SlopCash is: paying for merged code', 'Agents, sloperators and private security findings'];
  const nftOwn = ['Auction day: why launch through Umia', 'Token-only ventures and the full-stack launch', 'Disclosure and investor information in crypto', 'How the early bid and public auction work', 'Decision markets explained'];
  for (const [page, md, own, other, name] of [[drew, drewMd, drewOwn, nftOwn, 'Drew'], [nft, nftMd, nftOwn, drewOwn, 'NFTboi']]) {
    assert.deepEqual(chapterList(page, 'own'), own, `${name} own chapters (HTML)`);
    assert.deepEqual(mdList(md, `${name}'s own chapters:`), own, `${name} own chapters (Markdown)`);
    // The other guest's chapters are not on this page at all, in any list.
    for (const t of other) { assert.equal(chapterTitles(page).includes(t), false, `${name} page lists ${t}`); assert.equal(md.includes(t), false, `${name} md lists ${t}`); }
    // The joining chapter is shared, under the neutral label.
    assert.deepEqual(chapterList(page, 'shared'), ['Drew and NFTboi join']);
    assert.match(page, /Shared conversation with (NFTboi|Drew), not credited to one speaker\./);
    assert.match(md, /Shared conversation with (NFTboi|Drew), not credited to one speaker\.\n\nShared segment:\n\n- \[23:30\]/);
  }
  // Notes: each keeps only their own clause of the shared summary sentence.
  assert.match(drewMd, /\nDrew explains SlopCash, which attaches budgets to code repositories and pays only for contributions that get merged\.\n/);
  assert.equal(drewMd.includes('Umia'), false, 'nothing about Umia on Drew');
  // Visible copy only: the episode's own JSON-LD node (shared by every guest of Ep 09) still describes the whole episode.
  const shown = (page) => decode(page.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' '));
  assert.equal(shown(drew).includes('Umia'), false);
  assert.match(nftMd, /\nNFTboi explains how Umia runs its token auction and uses decision markets so holders can price major changes\.\n/);
  assert.equal(nftMd.includes('SlopCash'), false, 'nothing about SlopCash on NFTboi');
  assert.equal(shown(nft).includes('SlopCash'), false);
  // Takeaways: Drew's SlopCash takeaway and NFTboi's Umia takeaway, never the other way round.
  assert.deepEqual(takeawayList(drew, 'Takeaways from Drew').map((t) => t.slice(0, 20)), ['SlopCash lets a proj']);
  assert.deepEqual(takeawayList(nft, 'Takeaways from NFTboi').map((t) => t.slice(0, 20)), ['NFTboi describes Umi']);
  // Topics: no token launches for Drew, no security for NFTboi.
  assert.equal(guestTopicLinks('mil-itia', 'guest').includes('token-launches'), false, 'Drew is not credited with token launches');
  assert.ok(guestTopicLinks('mil-itia', 'guest').includes('security-and-investigations'), 'Drew: private security findings');
  assert.equal(guestTopicLinks('nftboi', 'guest').includes('security-and-investigations'), false, 'NFTboi is not credited with security');
  assert.ok(guestTopicLinks('nftboi', 'guest').includes('token-launches'), 'NFTboi: the Umia token auction');
  assert.equal(drewMd.split("## Topics Drew discussed")[1].split('##')[0].includes('token-launches'), false);
  assert.equal(nftMd.split("## Topics NFTboi discussed")[1].split('##')[0].includes('security-and-investigations'), false);
});

test('F-02 Ep 19: Justin Bebis never gets Steven Vinyl\'s takeaway, and each keeps their own chapters', () => {
  const part2 = epJson('19').parts.find((p) => p.label === 'Part 2');
  const stevenTakeaway = part2.takeaways.find((t) => t.startsWith('Steven Vinyl explains'));
  assert.ok(stevenTakeaway.includes('Justin Bebis came up with the idea'), 'the takeaway names Justin, but Steven is the speaker');
  const justin = html(OUT, 'guests/justinbebis'), steven = html(OUT, 'guests/stevenvinyl');
  const justinMd = read(OUT, 'guests/justinbebis/index.md'), stevenMd = read(OUT, 'guests/stevenvinyl/index.md');
  // Not on Justin's page anywhere, HTML or Markdown; on Steven's as his own takeaway.
  assert.equal(decode(justin).includes(stevenTakeaway), false);
  assert.equal(justinMd.includes(stevenTakeaway), false);
  assert.equal(takeawayList(justin, 'Takeaways from Justin Bebis').some((t) => /^Steven Vinyl/.test(t)), false);
  assert.ok(takeawayList(steven, 'Takeaways from Steven Vinyl').includes(stevenTakeaway));
  assert.ok(mdList(stevenMd, 'Takeaways from Steven Vinyl:').includes(stevenTakeaway));
  assert.equal(mdList(justinMd, 'Takeaways from Justin Bebis:').some((t) => t.startsWith('Steven Vinyl')), false);
  // Steven only has Justin's takeaways nowhere either.
  for (const t of part2.takeaways.filter((x) => /^Justin/.test(x))) { assert.equal(decode(steven).includes(t), false); assert.equal(stevenMd.includes(t), false); }
  // Chapters: Justin's arrival is his, Steven's arrival and the launch video are Steven's.
  assert.deepEqual(chapterList(steven, 'own'), ['Steven Vinyl joins for his first time on CR2', 'How the Mosh launch video was made']);
  assert.deepEqual(mdList(stevenMd, "Steven Vinyl's own chapters:"), ['Steven Vinyl joins for his first time on CR2', 'How the Mosh launch video was made']);
  const justinOwn = chapterList(justin, 'own');
  assert.ok(justinOwn.includes('Justin Bebis joins the show'));
  assert.ok(justinOwn.includes("Justin's case for a break-even worst case with the agentic liquid fund"));
  for (const t of ['Steven Vinyl joins for his first time on CR2', 'How the Mosh launch video was made']) assert.equal(chapterTitles(justin).includes(t), false, `Justin page lists ${t}`);
  for (const t of justinOwn.filter((t) => t !== 'Justin Bebis joins the show' && /Justin|rug risk|launch curve/i.test(t))) assert.equal(chapterTitles(steven).includes(t), false);
  // The rest of Part 2 is a shared conversation on both pages, labelled neutrally.
  for (const [page, md, other] of [[justin, justinMd, 'Steven Vinyl'], [steven, stevenMd, 'Justin Bebis']]) {
    assert.ok(chapterList(page, 'shared').includes('Wrapping up with Justin Bebis and Steven Vinyl'));
    assert.match(page, new RegExp(`Shared conversation with ${other}, not credited to one speaker\\.`));
    assert.match(md, new RegExp(`Shared conversation with ${other}, not credited to one speaker\\.`));
    assert.ok(mdList(md, 'Shared segment:').includes('Wrapping up with Justin Bebis and Steven Vinyl'));
  }
});

test('F-02 re-audit 2: Deebs is not credited with macro because "Bubblemaps" contains "ema"', () => {
  const evidence = epJson('11').chapters.map((c) => c.title).join('\n') + '\n' + epJson('11').takeaways.join('\n');
  assert.match(evidence, /Bubblemaps/);
  assert.equal(guestTopicLinks('deebs-defi', 'guest').includes('macro-and-markets'), false, 'Deebs HTML guest topics');
  const md = read(OUT, 'guests/deebs-defi/index.md');
  assert.equal(md.split('## Topics Deebs discussed')[1].split('##')[0].includes('macro-and-markets'), false, 'Deebs Markdown guest topics');
  // The macro hub is still listed as a topic of his episode, not of Deebs.
  assert.ok(guestTopicLinks('deebs-defi', 'episodes').includes('macro-and-markets'));
  // Genuine EMA references still count: that1618guy keeps macro credit.
  assert.ok(guestTopicLinks('that1618guy', 'guest').includes('macro-and-markets'));
});

// The individual topics ("Topics X discussed") and the episode-only topics ("Themes from the same
// episodes that the show notes do not credit to X") of a guest's Markdown endpoint, or of the same
// profile inside llms-full.txt.
const mdTopics = (md, heading) => [...(md.split(`\n${heading}`)[1] ?? '').split('\n## ')[0].split('\n\n- [Every')[0].matchAll(/\/topics\/([^/]+)\//g)].map((m) => m[1]).sort();
const mdGuestTopics = (md) => mdTopics(md, '## Topics ');
const mdEpisodeTopics = (md) => mdTopics(md, '## More topics from episodes featuring ');
const fullProfile = (slug) => { const full = read(OUT, 'llms-full.txt'); const own = read(OUT, `guests/${slug}/index.md`); const start = full.indexOf(own.split('\n')[0] + '\n'); assert.ok(start >= 0, `${slug} profile in llms-full.txt`); return full.slice(start, start + own.length); };

test('F-02 re-audit 3: Ola is credited with Macro and markets for his own market view chapter', () => {
  // The chapter that puts Ep 15 in the macro hub is in Ola's own segment (15:58 to 1:01:42).
  const ep15 = epJson('15');
  const view = ep15.chapters.find((c) => toSeconds(c.time) === toSeconds('57:16'));
  assert.equal(view.title, "Ola's market view: bearish now, bullish on what comes next");
  assert.ok(toSeconds('57:16') >= toSeconds('15:58') && toSeconds('57:16') < toSeconds('1:01:42'));
  const page = html(OUT, 'guests/thegreatola'), md = read(OUT, 'guests/thegreatola/index.md');
  assert.ok(chapterTitles(page).includes(view.title), 'chapter shown on Ola\'s page (HTML)');
  assert.ok(mdList(md, "Ola's segment:").includes(view.title), 'chapter shown on Ola\'s page (Markdown)');
  // Individually discussed, in HTML, Markdown and llms-full.txt.
  assert.ok(guestTopicLinks('thegreatola', 'guest').includes('macro-and-markets'), 'Ola HTML guest topics');
  assert.ok(mdGuestTopics(md).includes('macro-and-markets'), 'Ola Markdown guest topics');
  assert.ok(md.includes('## Topics Ola discussed\n\nFrom Ola\'s own segment of each episode.\n\n'));
  // Never under the statement that the show notes do not credit it to him.
  assert.equal(guestTopicLinks('thegreatola', 'episodes').includes('macro-and-markets'), false, 'Ola HTML episode-only topics');
  assert.equal(mdEpisodeTopics(md).includes('macro-and-markets'), false, 'Ola Markdown episode-only topics');
  const notCredited = page.match(/data-topics="guest">[\s\S]*?<\/ul>[\s\S]*?<p class="hub-note">Themes from the same episodes that the show notes do not credit to Ola\.<\/p>\s*<ul class="hub-links" data-topics="episodes">([\s\S]*?)<\/ul>/);
  assert.ok(notCredited, 'the uncredited list follows its note');
  assert.equal(notCredited[1].includes('/topics/macro-and-markets/'), false);
  const full = fullProfile('thegreatola');
  assert.equal(full, md, 'llms-full.txt carries the same Ola profile');
  assert.ok(mdGuestTopics(full).includes('macro-and-markets'), 'llms-full.txt: individual topic');
  assert.equal(mdEpisodeTopics(full).includes('macro-and-markets'), false, 'llms-full.txt: not in the uncredited list');
});

// Individual topics of every guest profile, each reviewed against that guest's own segment, notes
// and takeaways. Re-audit 3 added Macro and markets to Ola (his 57:16 market view); no other
// profile's individual topics changed in that fix.
const GUEST_TOPICS = {
  '0xabhip': ['tokenised-stocks', 'crypto-marketing', 'young-crypto-voices', 'defi-and-onchain-finance'],
  'andrewaskshow': ['robinhood-chain', 'token-launches'],
  'avgjoescrypto': ['macro-and-markets', 'mosh'],
  'banditxbt': ['robinhood-chain', 'social-trading'],
  'berdyn': ['robinhood-chain', 'social-trading'],
  'bignillcollect': ['tokenised-stocks', 'security-and-investigations'],
  'captaincketh': ['ai-and-agents', 'crypto-marketing', 'young-crypto-voices'],
  'chewie-xo': ['bitcoin-and-quantum'],
  'crypsaf': ['robinhood-chain'],
  'datalust-xyz': ['robinhood-chain', 'tokenised-stocks', 'defi-and-onchain-finance'],
  'deebs-defi': ['robinhood-chain', 'social-trading', 'crypto-marketing', 'security-and-investigations'],
  'elizacreatez': ['tokenised-stocks', 'security-and-investigations'],
  'galileowilson': ['social-trading', 'ai-and-agents', 'crypto-marketing', 'young-crypto-voices', 'bitcoin-and-quantum'],
  'giantherios': ['token-launches', 'crypto-marketing', 'young-crypto-voices', 'bitcoin-and-quantum'],
  'honey8bb': ['social-trading'],
  'horkays': ['social-trading'],
  // Ep 22 Part 1 own chapters: "AI cyber threats" (2:34), "Creator monetisation" (28:24), quantum and Satoshi's wallet (2:34, 5:45).
  'julianstafford': ['ai-and-agents', 'crypto-marketing', 'young-crypto-voices', 'bitcoin-and-quantum'],
  'justinbebis': ['robinhood-chain', 'ai-and-agents', 'macro-and-markets', 'token-launches', 'crypto-marketing', 'mosh', 'bitcoin-and-quantum', 'defi-and-onchain-finance', 'security-and-investigations'],
  'marcellovtv': ['social-trading'],
  'mfisher10x': ['tokenised-stocks', 'ai-and-agents', 'young-crypto-voices', 'defi-and-onchain-finance'],
  'mil-itia': ['ai-and-agents', 'security-and-investigations'],
  'nftboi': ['token-launches'],
  'oxsimplefarmer': ['social-trading', 'crypto-marketing', 'defi-and-onchain-finance'],
  'phtevenstrong': ['social-trading', 'defi-and-onchain-finance', 'security-and-investigations'],
  'sevenonchain': ['crypto-marketing', 'bitcoin-and-quantum'],
  'srinigoes': ['tokenised-stocks', 'security-and-investigations'],
  'stevenvinyl': ['token-launches', 'mosh'],
  'that1618guy': ['robinhood-chain', 'tokenised-stocks', 'social-trading', 'ai-and-agents', 'macro-and-markets', 'token-launches', 'bitcoin-and-quantum', 'defi-and-onchain-finance', 'security-and-investigations'],
  'thegreatola': ['ai-and-agents', 'macro-and-markets', 'young-crypto-voices', 'security-and-investigations'],
  'tomwanhh': ['robinhood-chain', 'tokenised-stocks', 'bitcoin-and-quantum', 'defi-and-onchain-finance'],
  'zjbrenner': ['robinhood-chain', 'social-trading'],
};

test('F-02 re-audit 3: no guest gains or loses individual topic credit beyond the reviewed set', () => {
  assert.deepEqual(guestDirs().sort(), Object.keys(GUEST_TOPICS).sort());
  for (const [slug, expected] of Object.entries(GUEST_TOPICS)) {
    const md = read(OUT, `guests/${slug}/index.md`);
    assert.deepEqual(guestTopicLinks(slug, 'guest'), [...expected].sort(), `${slug} HTML guest topics`);
    assert.deepEqual(mdGuestTopics(md), [...expected].sort(), `${slug} Markdown guest topics`);
    assert.deepEqual(mdGuestTopics(fullProfile(slug)), [...expected].sort(), `${slug} llms-full.txt guest topics`);
    // A hub is either the guest's own topic or an episode-only one, never both.
    for (const t of guestTopicLinks(slug, 'episodes')) assert.equal(expected.includes(t), false, `${slug}: ${t} in both lists`);
  }
  // The attribution controls from earlier rounds hold.
  for (const [slug, t] of [['deebs-defi', 'macro-and-markets'], ['giantherios', 'macro-and-markets'], ['giantherios', 'ai-and-agents'], ['giantherios', 'mosh'], ['captaincketh', 'macro-and-markets'], ['captaincketh', 'bitcoin-and-quantum'], ['stevenvinyl', 'macro-and-markets'], ['stevenvinyl', 'bitcoin-and-quantum'], ['chewie-xo', 'crypto-marketing'], ['mil-itia', 'token-launches'], ['nftboi', 'security-and-investigations']]) assert.equal(GUEST_TOPICS[slug].includes(t), false, `${slug} is not credited with ${t}`);
});

test('F-02 re-audit 3 sweep: a chapter that puts an episode in a hub, shown as a guest\'s own chapter, credits that guest', () => {
  // Read every hub's curated chapter evidence (`also`) and evidence pattern from src/lib/topics.ts.
  const src = read(repo, 'src/lib/topics.ts');
  const hubs = src.split(/\n  \{\n\s*slug:'/).slice(1).map((b) => ({
    slug: b.match(/^[^']+/)[0],
    also: (b.match(/\n\s*also:(\{.*\}),\n/) ?? [])[1],
    evidence: b.match(/\n\s*evidence:(\/.*\/[a-z]*),?\n/)[1],
  })).map((h) => ({ ...h, also: h.also ? JSON.parse(h.also.replace(/'/g, '"')) : {}, evidence: new Function(`return ${h.evidence}`)() }));
  assert.equal(hubs.length, Object.keys(HUB_MEMBERS).length);
  assert.ok(hubs.find((h) => h.slug === 'macro-and-markets').also['15'].includes('57:16'));
  let checked = 0;
  for (const slug of guestDirs()) {
    const md = read(OUT, `guests/${slug}/index.md`);
    for (const ep of md.split('\n### ').slice(1)) {
      const n = ep.match(/\/episodes\/ep-(\d{2})-/)[1];
      const blocks = ep.split('\n\n');
      for (let i = 0; i < blocks.length - 1; i++) {
        // Own chapters only ("X's segment:" or "X's own chapters:"); shared segment chapters are credited to nobody.
        if (!/(segment|own chapters):$/.test(blocks[i]) || /^Shared segment:$/.test(blocks[i])) continue;
        for (const m of blocks[i + 1].matchAll(/^- \[([\d:]+)\]\([^)]*\) (.*)$/gm)) {
          for (const h of hubs) for (const t of h.also[n] ?? []) {
            if (toSeconds(t) !== toSeconds(m[1])) continue;
            checked++;
            assert.ok(GUEST_TOPICS[slug].includes(h.slug), `${slug}: Ep ${n} ${t} "${m[2]}" is ${h.slug} evidence in their own segment`);
            assert.equal(mdEpisodeTopics(md).includes(h.slug), false, `${slug}: ${h.slug} listed as not credited`);
          }
        }
      }
    }
  }
  assert.ok(checked >= 30, `checked ${checked} curated chapters on guest pages`);
  // The macro pattern now reads "market view" (only Ola's chapter uses it) without new false positives.
  const macro = hubs.find((h) => h.slug === 'macro-and-markets').evidence;
  for (const s of ["Ola's market view: bearish now, bullish on what comes next", 'Market overview: Bitcoin risk-off', "the week's market mood", 'Weekly EMA', 'EMAs']) assert.match(s, macro);
  for (const s of ['Bubblemaps', 'preEMA', 'EMApost', 'a marketing view', 'market makers review']) assert.doesNotMatch(s, macro);
});

test('F-02 re-audit 2: Ep 14 takeaways mixing the hosts and that1618guy are shared, not his own', () => {
  const ep14 = epJson('14');
  const mixed = ep14.takeaways.filter((t) => /^On (Netflix's FTX series|Jensen's return), the hosts say/.test(t));
  assert.equal(mixed.length, 2);
  for (const t of mixed) assert.match(t, /\. that1618guy /, 'the guest\'s position follows in a separate sentence');
  const page = html(OUT, 'guests/that1618guy'), md = read(OUT, 'guests/that1618guy/index.md');
  const own = takeawayList(page, 'Takeaways from that1618guy'), ownMd = mdList(md, 'Takeaways from that1618guy:');
  for (const t of mixed) {
    assert.equal(own.includes(t), false, 'not an individual takeaway (HTML)');
    assert.equal(ownMd.includes(t), false, 'not an individual takeaway (Markdown)');
    assert.ok(takeawayList(page, 'Shared takeaways').includes(t), 'shown whole as shared (HTML)');
    assert.ok(mdList(md, 'Shared takeaways:').includes(t), 'shown whole as shared (Markdown)');
  }
  assert.equal(own.some((t) => /the hosts/.test(t)), false);
  assert.equal(ownMd.some((t) => /the hosts/.test(t)), false);
  assert.match(page, /Shared conversation with the hosts, not credited to one speaker\./);
  assert.match(md, /Shared conversation with the hosts, not credited to one speaker\.\n\nShared takeaways:/);
  // His own Ep 14 takeaway is still his.
  const solo = ep14.takeaways.find((t) => t.startsWith('that1618guy sees Bitcoin in a bottoming phase'));
  assert.ok(own.includes(solo));
  assert.ok(ownMd.includes(solo));
});

test('F-05 guest profiles carry their own chapters and takeaways where the show notes have them', () => {
  const ruto = html(OUT, 'guests/giantherios');
  const takeaway = epJson('21').takeaways.find((t) => t.startsWith('Ruto'));
  assert.ok(decode(ruto).includes(takeaway), 'Ruto takeaway shown');
  // Guests who share an episode but have separate segments get different chapters.
  const justin = chapterTitles(html(OUT, 'guests/justinbebis'));
  assert.ok(justin.includes('In the Hood: Justin joins the show'));
  assert.equal(chapterTitles(ruto).includes('In the Hood: Justin joins the show'), false);
  // Every chapter on a guest page is a real chapter of one of their episodes.
  for (const d of guestDirs()) {
    const titles = chapterTitles(html(OUT, `guests/${d}`));
    const real = new Set(readdirSync(join(repo, 'src/content/episodes')).filter((f) => f.endsWith('.json')).flatMap((f) => { const e = JSON.parse(read(repo, `src/content/episodes/${f}`)); return [...(e.chapters ?? []), ...(e.parts ?? []).flatMap((p) => p.chapters)].map((c) => ukSpelling(c.title)); }));
    for (const t of titles) assert.ok(real.has(t), `${d}: ${t}`);
  }
});

test('F-05 Seven and Chewie get distinct, source grounded contributions plus clearly labelled shared material', () => {
  const ep20 = epJson('20');
  for (const t of ["Who are Seven and Chewie? Chewie's story", 'Seven: from agency founder to CoConnect', 'How Seven would spend a small campaign budget']) assert.ok(ep20.chapters.some((c) => c.title === t), t);
  const seven = html(OUT, 'guests/sevenonchain'), chewie = html(OUT, 'guests/chewie-xo');
  const sevenMd = read(OUT, 'guests/sevenonchain/index.md'), chewieMd = read(OUT, 'guests/chewie-xo/index.md');
  const sevenOwn = ['Seven: from agency founder to CoConnect', 'How Seven would spend a small campaign budget'];
  const chewieOwn = ["Who are Seven and Chewie? Chewie's story"];
  assert.deepEqual(chapterList(seven, 'own'), sevenOwn);
  assert.deepEqual(chapterList(chewie, 'own'), chewieOwn);
  assert.deepEqual(mdList(sevenMd, "Seven's own chapters:"), sevenOwn);
  assert.deepEqual(mdList(chewieMd, "Chewie's own chapters:"), chewieOwn);
  for (const t of sevenOwn) { assert.equal(chapterTitles(chewie).includes(t), false); assert.equal(chewieMd.includes(t), false); }
  for (const t of chewieOwn) { assert.equal(chapterTitles(seven).includes(t), false); assert.equal(sevenMd.includes(t), false); }
  assert.notDeepEqual(chapterTitles(seven), chapterTitles(chewie), 'the two profiles no longer list the same chapters');
  // Shared episode material is kept, under the neutral label, on both pages.
  for (const [page, md, other] of [[seven, sevenMd, 'Chewie'], [chewie, chewieMd, 'Seven']]) {
    assert.match(page, new RegExp(`Shared conversation with ${other}, not credited to one speaker\\.`));
    assert.match(md, new RegExp(`Shared conversation with ${other}, not credited to one speaker\\.`));
    const shared = chapterList(page, 'shared');
    for (const t of ['Seven and Chewie join the show', 'Running a team of AI agents as the orchestrator', 'Wrapping up with Seven and Chewie']) assert.ok(shared.includes(t), t);
    assert.deepEqual(mdList(md, 'Shared segment:'), shared);
    assert.deepEqual(takeawayList(page, 'Shared takeaways'), ['The guests see the quantum threat to Bitcoin as a long-term risk, not an immediate one.']);
    assert.match(md, /Shared takeaways:\n\n- The guests see the quantum threat/);
    assert.equal(takeawayList(page, `Takeaways from ${other === 'Chewie' ? 'Seven' : 'Chewie'}`).length, 0, 'no takeaway is credited to one of them alone');
  }
  // No invented biography: every chapter on either page is a real Ep 20 chapter.
  const real = new Set(ep20.chapters.map((c) => c.title));
  for (const t of [...chapterTitles(seven), ...chapterTitles(chewie)]) assert.ok(real.has(t), t);
  // Topics follow the individual evidence: the campaign budget chapter is Seven's.
  assert.ok(guestTopicLinks('sevenonchain', 'guest').includes('crypto-marketing'));
  assert.equal(guestTopicLinks('chewie-xo', 'guest').includes('crypto-marketing'), false);
});

// Membership established by reading each episode's summary, takeaways and chapter titles,
// independently of the matching rules in src/lib/topics.ts.
const HUB_MEMBERS = {
  'robinhood-chain': ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '16', '17', '23'],
  'tokenised-stocks': ['02', '04', '06', '12', '13', '16'],
  'social-trading': ['02', '03', '04', '05', '06', '07', '10', '11', '12', '17', '18', '23'],
  'ai-and-agents': ['01', '02', '05', '07', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23'],
  'macro-and-markets': ['03', '08', '10', '11', '12', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23'],
  'token-launches': ['01', '02', '03', '05', '07', '09', '12', '13', '14', '15', '16', '17', '19', '21'],
  'crypto-marketing': ['04', '11', '12', '14', '16', '17', '18', '19', '20', '21', '22'],
  'young-crypto-voices': ['13', '15', '16', '17', '18', '21', '22'],
  'mosh': ['01', '03', '05', '08', '09', '11', '13', '15', '17', '19', '21'],
  'bitcoin-and-quantum': ['03', '06', '12', '13', '14', '16', '17', '18', '19', '20', '21', '22', '23'],
  'defi-and-onchain-finance': ['01', '03', '04', '06', '09', '10', '12', '13', '16'],
  'security-and-investigations': ['02', '03', '07', '08', '09', '10', '11', '12', '14', '15', '16', '17', '20'],
};
// Coverage the audit found missing, each with the chapter that shows it.
const AUDIT_CASES = [
  ['robinhood-chain', '16', /Robinhood Chain/], ['token-launches', '05', /launchpads|bundle/i],
  ['ai-and-agents', '14', /\bAI\b/], ['ai-and-agents', '16', /\bAI\b/],
  // Re-audit 1.
  ['ai-and-agents', '01', /AI agent swarm/], ['crypto-marketing', '12', /^Creators at the conference$/],
  // Fix round 2 sweep of every hub against every chapter.
  ['ai-and-agents', '02', /agentic finance/], ['ai-and-agents', '07', /\bAI\b/], ['ai-and-agents', '19', /agentic liquid fund/],
  ['social-trading', '18', /trading competition/], ['crypto-marketing', '04', /Creator capital markets/],
  ['crypto-marketing', '11', /\bKOL\b/], ['crypto-marketing', '14', /creator coin/], ['defi-and-onchain-finance', '03', /Dashboard/],
  // Re-audit 2: Ola's market view (57:16) and AI and crypto competing for capital (1:09:27).
  ['macro-and-markets', '15', /market view: bearish now, bullish/],
];
// Chapters a hub's evidence pattern matches that were reviewed and are not coverage of the theme.
const REVIEWED_NOT_MEMBERS = {
  'robinhood-chain': { '19': 'a Robinhood app listing and Mosh expansion, not the chain', '21': 'Robinhood the company turning growth into revenue', '22': 'a 2027 outlook mention inside the wrap-up chapter; the summary, takeaways and topics do not cover the chain' },
  'token-launches': { '22': 'exchange listings in the wrap-up chapter, not token launches or launchpads' },
  'crypto-marketing': { '07': 'growth of Robinhood Chain on the Q3 call, not marketing' },
  'defi-and-onchain-finance': { '19': 'stablecoin inflows as a market signal (macro), the Mosh app dashboard, token fee yield', '20': 'stablecoin flows as a market signal (macro)' },
  'security-and-investigations': { '04': 'winning the hackathon, not a hack', '22': 'cybersecurity in passing within AI adoption, not crypto security or onchain investigations' },
};

test('F-03 topic hubs list every episode with documented coverage, and no other', () => {
  assert.deepEqual(topicDirs().sort(), Object.keys(HUB_MEMBERS).sort());
  for (const [slug, expected] of Object.entries(HUB_MEMBERS)) {
    const list = ofType(html(OUT, `topics/${slug}`), 'ItemList')[0];
    const got = list.itemListElement.map((i) => i.url.match(/\/episodes\/ep-(\d{2})-/)[1]).sort();
    assert.deepEqual(got, [...expected].sort(), `${slug} episodes`);
    const md = read(OUT, `topics/${slug}/index.md`);
    for (const n of expected) assert.ok(md.includes(`/episodes/${episodePath(n)}/`), `${slug} markdown lists Ep ${n}`);
  }
  for (const [slug, n, re] of AUDIT_CASES) {
    const e = epJson(n);
    const titles = [...(e.chapters ?? []), ...(e.parts ?? []).flatMap((p) => p.chapters)].map((c) => c.title);
    assert.ok(titles.some((t) => re.test(t)), `Ep ${n} has a chapter on ${slug}`);
    assert.ok(HUB_MEMBERS[slug].includes(n));
    assert.ok(hrefs(html(OUT, `episodes/${episodePath(n)}`)).has(`/topics/${slug}/`), `Ep ${n} links ${slug}`);
  }
  // Ep 08 is tagged "trading", but its notes never cover social or copy trading.
  assert.equal(HUB_MEMBERS['social-trading'].includes('08'), false);
});

test('F-03 Ep 01 is an AI hub episode, Ep 12 a creators hub episode and Ep 15 a macro hub episode in HTML, JSON-LD, Markdown and episode links', () => {
  // Ep 15: the macro evidence sits in the verified summary and topics, alongside two market chapters.
  const ep15 = epJson('15');
  assert.ok(ep15.topics.includes('AI bubble'));
  assert.match(ep15.summary, /AI bubble/);
  const ep15Chapters = new Map(ep15.chapters.map((c) => [toSeconds(c.time), c.title]));
  assert.match(ep15Chapters.get(toSeconds('57:16')), /market view: bearish now, bullish/);
  assert.match(ep15Chapters.get(toSeconds('1:09:27')), /AI and crypto fighting over the same dollar, and has the bubble popped\?/);
  for (const [slug, n] of [['ai-and-agents', '01'], ['crypto-marketing', '12'], ['macro-and-markets', '15']]) {
    const path = `/episodes/${episodePath(n)}/`;
    const page = html(OUT, `topics/${slug}`);
    assert.match(page, new RegExp(`<ol class="hub-episodes">[\\s\\S]*href="${path}"[\\s\\S]*</ol>`), `${slug} HTML list has Ep ${n}`);
    assert.ok(ofType(page, 'ItemList')[0].itemListElement.some((i) => i.url === `${SITE}${path}`), `${slug} ItemList has Ep ${n}`);
    assert.ok(read(OUT, `topics/${slug}/index.md`).includes(`${SITE}${path}`), `${slug} Markdown has Ep ${n}`);
    assert.ok(hrefs(html(OUT, `episodes/${episodePath(n)}`)).has(`/topics/${slug}/`), `Ep ${n} links back to ${slug}`);
    assert.ok(read(OUT, `episodes/${episodePath(n)}/index.md`).includes(`/topics/${slug}/`), `Ep ${n} Markdown links ${slug}`);
  }
});

test('F-03 sweep: every chapter a hub pattern matches is a member or a reviewed exclusion', () => {
  const src = read(repo, 'src/lib/topics.ts');
  const slugs = [...src.matchAll(/slug:'([^']+)'/g)].map((m) => m[1]);
  const patterns = [...src.matchAll(/evidence:(\/.*\/[a-z]*),?\n/g)].map((m) => new Function(`return ${m[1]}`)());
  assert.equal(patterns.length, slugs.length);
  const files = readdirSync(join(repo, 'src/content/episodes')).filter((f) => /^ep-\d{2}\.json$/.test(f));
  slugs.forEach((slug, i) => {
    for (const f of files) {
      const n = f.slice(3, 5); const e = epJson(n);
      const hit = [...(e.chapters ?? []), ...(e.parts ?? []).flatMap((p) => p.chapters)].find((c) => patterns[i].test(c.title));
      if (!hit || HUB_MEMBERS[slug].includes(n)) continue;
      assert.ok(REVIEWED_NOT_MEMBERS[slug]?.[n], `${slug}: Ep ${n} chapter "${hit.title}" is neither a member nor a reviewed exclusion`);
    }
  });
});

test('F-07 UK English: en_GB locale, programme, and UK spelling across hubs, episodes, archive, llms files and JSON-LD', () => {
  for (const p of ['index.html', 'episodes/index.html', 'topics/index.html', 'guests/giantherios/index.html', 'topics/robinhood-chain/index.html']) {
    const page = read(OUT, p);
    assert.match(page, /<meta property="og:locale" content="en_GB"/, p);
    assert.match(page, /<html lang="en-GB"/, p);
    assert.doesNotMatch(page, /THE PROGRAM\b/, p);
  }
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
  for (const dir of ['guests', 'topics']) for (const f of walk(join(OUT, dir))) assert.doesNotMatch(readFileSync(f, 'utf8'), /tokeniz/i, f);
  // Every episode page and Markdown endpoint, the archive, llms.txt and llms-full.txt, and every
  // structured description, use the same UK spelling (URLs and names are left alone).
  const US = /\btokeniz(e|ed|es|ing|ation|ations)\b|\bgray (areas?|zones?)\b|\banalogs?\b|\bcenters?\b/i;
  const visible = (page) => page.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ');
  const metas = (page) => [...page.matchAll(/<meta[^>]+content="([^"]*)"/g)].map((m) => m[1]).join(' ');
  const files = [...walk(join(OUT, 'episodes')).filter((f) => /\.(html|md)$/.test(f)), join(OUT, 'llms.txt'), join(OUT, 'llms-full.txt'), join(OUT, 'index.html'), join(OUT, 'partners/index.md'), join(OUT, 'sitemap-videos.xml')];
  assert.ok(files.filter((f) => f.endsWith('.md')).length >= 21, 'episode Markdown endpoints scanned');
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    const prose = f.endsWith('.html') ? decode(visible(text) + ' ' + metas(text)) : text;
    assert.doesNotMatch(prose, US, f);
    assert.doesNotMatch(prose, DASH, f);
  }
  // Every JSON-LD description on every page of the build: WebPage, VideoObject, PodcastEpisode and the rest.
  const htmlFiles = walk(OUT).filter((f) => f.endsWith('.html'));
  let descriptions = 0;
  for (const f of htmlFiles) {
    for (const m of readFileSync(f, 'utf8').matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      const stack = [JSON.parse(m[1])];
      while (stack.length) {
        const v = stack.pop();
        if (Array.isArray(v)) stack.push(...v);
        else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
          if (typeof x === 'string' && /^(description|name|headline|abstract|text)$/.test(k)) { descriptions += 1; assert.doesNotMatch(x, US, `${f} ${k}`); }
          else stack.push(x);
        }
      }
    }
  }
  assert.ok(descriptions > 500, `scanned ${descriptions} structured strings`);
  for (const n of ['02', '04', '16']) {
    const page = html(OUT, `episodes/${episodePath(n)}`);
    for (const node of nodes(page).filter((x) => ['WebPage', 'VideoObject', 'PodcastEpisode'].includes(x['@type']))) assert.doesNotMatch(node.description ?? '', /tokeniz/i, `Ep ${n} ${node['@type']}`);
  }
  assert.match(read(OUT, 'episodes/index.html'), /Tokenised stocks|tokenised stocks/);
  const graphText = JSON.stringify(jsonld(html(OUT, 'guests/giantherios')));
  assert.match(graphText, /"inLanguage":"en-GB"/);
  assert.doesNotMatch(graphText, /"inLanguage":"en"[,}]/);
});

test('F-08 guest and topic lastmod include hub publication, hub edits and linked guides', () => {
  for (const b of [BUILDS[0], BUILDS.find((x) => x.name === 'multi-published')]) {
    const byLoc = new Map(sitemapEntries(read(b.dir, 'sitemap-pages.xml')).map((e) => [e.loc, e.lastmod]));
    for (const d of guestDirs()) {
      const loc = `${SITE}/guests/${d}/`;
      const guides = b.published.filter((a) => a.guests.some((g) => guestSlug(g) === d)).map((a) => a.published);
      const eps = ofType(html(b.dir, `guests/${d}`), 'PodcastEpisode').map((e) => e.datePublished);
      const expected = [pageDates.guests, ...guides].sort().at(-1);
      assert.ok(byLoc.get(loc) >= expected, `${loc} lastmod ${byLoc.get(loc)} >= ${expected}`);
      for (const e of eps) assert.ok(byLoc.get(loc) >= e, `${loc} lastmod not before its episodes`);
      assert.equal(ofType(html(b.dir, `guests/${d}`), 'ProfilePage')[0].dateModified, byLoc.get(loc), `${d} dateModified`);
    }
    for (const d of topicDirs()) {
      const loc = `${SITE}/topics/${d}/`;
      const guides = b.published.filter((a) => a.topics.includes(d)).map((a) => a.published);
      assert.ok(byLoc.get(loc) >= [pageDates.topics, ...guides].sort().at(-1), `${loc} lastmod`);
      assert.equal(ofType(html(b.dir, `topics/${d}`), 'CollectionPage')[0].dateModified, byLoc.get(loc), `${d} dateModified`);
    }
  }
});

test('AC-5 generated hub output has no em or en dashes, including JSON-LD and markdown', () => {
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
  for (const dir of ['guests', 'topics', 'articles']) for (const f of walk(join(OUT, dir))) assert.doesNotMatch(readFileSync(f, 'utf8'), DASH, f);
  for (const set of SETS) for (const f of walk(join(setOut(set), 'articles'))) assert.doesNotMatch(readFileSync(f, 'utf8'), DASH, f);
});
