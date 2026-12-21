// Builds the real site (about 3 seconds each) and checks the rendered guest profiles, topic
// hubs and guides: canonicals, JSON-LD, internal links, sitemap, llms.txt and draft handling.
// Build 1 is the production build. Build 2 adds a published fixture guide
// (tests/fixtures/articles, CR2_ARTICLE_FIXTURES=1) to check the published path end to end.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { episodes, guests, hosts } from '../src/data.ts';
import { normaliseHandle, guestSlug, handlesIn } from '../src/lib/hub-utils.ts';
import { distUrls, sitemapEntries, ALWAYS } from '../scripts/indexnow.mjs';

const repo = new URL('..', import.meta.url).pathname;
const SITE = 'https://chillwithr2.com';
// Inside the repo (node_modules is git ignored) so Astro can move assets without crossing devices.
const outRoot = join(repo, 'node_modules/.cache/cr2-hubs-test');
const OUT = join(outRoot, 'default');
const FIX = join(outRoot, 'fixtures');
const DASH = new RegExp('[\\u2013\\u2014]');

function build(outDir, extraEnv = {}) {
  rmSync(outDir, { recursive: true, force: true });
  const env = { ...process.env, CR2_ARTICLE_FIXTURES: '', CR2_PREVIEW_DRAFTS: '', ...extraEnv };
  const r = spawnSync(process.execPath, [join(repo, 'node_modules/astro/bin/astro.mjs'), 'build', '--outDir', outDir], { cwd: repo, env, encoding: 'utf8', timeout: 180000 });
  assert.equal(r.status, 0, `astro build failed\n${r.stdout}\n${r.stderr}`);
}
before(() => {
  build(OUT);
  build(FIX, { CR2_ARTICLE_FIXTURES: '1' });
}, { timeout: 400000 });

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
  const notes = md.split('## Episodes')[1].split('\n').filter((l) => l && !l.startsWith('#') && !l.startsWith('- ['));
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

test('AC-3 drafts are not built, listed, indexed or in any discovery file', () => {
  const drafts = readdirSync(join(repo, 'src/content/articles')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(read(repo, `src/content/articles/${f}`))).filter((a) => a.status === 'draft');
  assert.ok(drafts.length >= 2);
  const idx = html(OUT, 'articles');
  assert.equal(robots(idx), 'noindex, follow');
  assert.equal(canonical(idx), undefined);
  assert.equal(existsSync(join(OUT, 'articles/index.md')), false);
  const locs = sitemapLocs(OUT);
  assert.equal(locs.some((l) => l.includes('/articles/')), false);
  const llms = read(OUT, 'llms.txt'); const full = read(OUT, 'llms-full.txt');
  assert.equal(llms.includes('/articles/'), false);
  for (const a of drafts) {
    assert.equal(existsSync(join(OUT, 'articles', a.slug)), false, `${a.slug} must not be built`);
    for (const f of [llms, full, idx, read(OUT, 'sitemap-pages.xml'), read(OUT, 'index.html')]) assert.equal(f.includes(a.slug), false, `${a.slug} leaked`);
  }
  // No page in the production build links to /articles/ while nothing is published.
  for (const p of ['index.html', 'episodes/index.html', 'guests/index.html', 'topics/index.html']) assert.equal(hrefs(read(OUT, p)).has('/articles/'), false, p);
});

test('AC-3 a published guide renders with Article JSON-LD, attribution, episode embed and CTAs', () => {
  const slug = 'fixture-published-guide';
  const page = html(FIX, `articles/${slug}`);
  const url = `${SITE}/articles/${slug}/`;
  assertSeo(page, url);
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
  assert.match(page, /data-yt="qIvs1olDPTc"|data-yt="FioQCDSvzGg"/);
  assert.match(page, /youtube\.com\/watch\?v=qIvs1olDPTc&amp;t=1333s/);
  const links = hrefs(page);
  for (const l of ['/book/', '/partners/', `/episodes/${episodePath('19')}/`, '/topics/mosh/', '/guests/justinbebis/', '/guests/stevenvinyl/']) assert.ok(links.has(l), `guide links ${l}`);
  assert.doesNotMatch(page, /Draft for review/);
  // Once published, /articles/ is indexable and both URLs are in the sitemap and llms.txt.
  const idx = html(FIX, 'articles');
  assert.match(robots(idx), /^index, follow/);
  assert.equal(canonical(idx), `${SITE}/articles/`);
  assert.ok(hrefs(idx).has(`/articles/${slug}/`));
  const locs = sitemapLocs(FIX);
  assert.ok(locs.includes(`${SITE}/articles/`) && locs.includes(url));
  assert.match(read(FIX, 'llms.txt'), new RegExp(`${SITE}/articles/${slug}/index\\.md`));
  assert.ok(existsSync(join(FIX, 'articles/index.md')) && existsSync(join(FIX, 'articles', slug, 'index.md')));
  // The guide is linked from its episode, its guests and its topics; drafts are still excluded.
  for (const p of [`episodes/${episodePath('19')}`, 'guests/justinbebis', 'topics/mosh']) assert.ok(hrefs(html(FIX, p)).has(`/articles/${slug}/`), `${p} links the guide`);
  assert.ok(hrefs(read(FIX, 'index.html')).has('/articles/'), 'footer links Guides once published');
  for (const d of ['ruto-is-your-feed-your-resume', 'building-is-easy-business-is-hard']) assert.equal(existsSync(join(FIX, 'articles', d)), false);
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

test('AC-4 internal links: episodes to guests and topics, home and archive to hubs and Ep 16 to 21', () => {
  for (const e of episodes) {
    const dir = episodePath(e.number); if (!dir) continue;
    const links = hrefs(html(OUT, `episodes/${dir}`));
    for (const h of handlesIn(e.guests).filter((h) => !hostKeys.has(h))) assert.ok(links.has(`/guests/${guestSlug(h)}/`), `Ep ${e.number} links @${h}`);
    assert.ok([...links].some((l) => /^\/topics\/[^/]+\/$/.test(l)), `Ep ${e.number} links a topic hub`);
    for (const l of ['/episodes/', '/guests/', '/topics/', '/book/', '/partners/']) assert.ok(links.has(l), `Ep ${e.number} links ${l}`);
  }
  const home = hrefs(read(OUT, 'index.html'));
  for (const l of ['/episodes/', '/guests/', '/topics/', '/book/', '/partners/']) assert.ok(home.has(l), `home links ${l}`);
  for (const n of ['16', '17', '18', '19', '20', '21']) assert.ok(home.has(`/episodes/${episodePath(n)}/`), `home links Ep ${n}`);
  const archive = hrefs(read(OUT, 'episodes/index.html'));
  assert.ok(archive.has('/topics/') && archive.has('/guests/'));
  for (const p of ['guests/index.html', 'topics/index.html', `topics/${topicDirs()[0]}/index.html`, 'guests/justinbebis/index.html']) {
    const l = hrefs(read(OUT, p));
    for (const n of ['16', '17', '18', '19', '20', '21']) assert.ok(l.has(`/episodes/${episodePath(n)}/`), `${p} links Ep ${n}`);
  }
});

test('AC-4 IndexNow --dist sends every indexable page plus /episodes/, and never a draft', () => {
  const urls = distUrls(OUT);
  for (const u of ALWAYS) assert.ok(urls.includes(u));
  for (const loc of sitemapLocs(OUT)) assert.ok(urls.includes(loc), loc);
  assert.equal(urls.some((u) => u.includes('/articles/')), false);
  const recent = distUrls(OUT, '2026-12-17');
  assert.ok(recent.includes(`${SITE}/episodes/${episodePath('21')}/`) && recent.includes(`${SITE}/guests/giantherios/`));
  assert.equal(recent.includes(`${SITE}/episodes/${episodePath('03')}/`), false);
  assert.ok(recent.includes(`${SITE}/episodes/`));
  assert.throws(() => distUrls(join(outRoot, 'missing')), /run npm run build/);
});

test('AC-5 generated hub output has no em or en dashes, including JSON-LD and markdown', () => {
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
  for (const dir of ['guests', 'topics', 'articles']) for (const f of walk(join(OUT, dir))) assert.doesNotMatch(readFileSync(f, 'utf8'), DASH, f);
  for (const f of walk(join(FIX, 'articles'))) assert.doesNotMatch(readFileSync(f, 'utf8'), DASH, f);
});
