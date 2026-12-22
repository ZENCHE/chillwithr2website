import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { normaliseHandle, guestSlug, handlesIn, dedupeGuests, sentences, sentencesMentioning, guestAliases, matchesHub, normaliseTopic, hasDash, isPublished, toSeconds, capitalise, decapitalise, speakerOf, splitClauses, ukSpelling } from '../src/lib/hub-utils.ts';
import { episodes, guests, hosts } from '../src/data.ts';

const repo = new URL('..', import.meta.url).pathname;
const DASH = new RegExp('[\\u2013\\u2014]');

test('handles normalise to one key and slugs are clean kebab case', () => {
  assert.equal(normaliseHandle('@Chewie_xo'), 'chewie_xo');
  assert.equal(normaliseHandle(' justinbebis '), 'justinbebis');
  assert.equal(guestSlug('@Chewie_xo'), 'chewie-xo');
  assert.equal(guestSlug('nftboi_'), 'nftboi');
  assert.equal(guestSlug('DataLust_xyz'), 'datalust-xyz');
  assert.equal(guestSlug('0xAbhiP'), '0xabhip');
  assert.deepEqual(handlesIn('@justinbebis · @StevenVinyl · @JustinBebis'), ['justinbebis', 'stevenvinyl']);
  assert.deepEqual(handlesIn('Hosts only'), []);
});

test('dedupeGuests keeps the first entry per handle and rejects slug or name collisions', () => {
  const out = dedupeGuests([{ name: 'A', handle: 'abc', role: 'r' }, { name: 'A again', handle: '@ABC', role: 'r2' }, { name: 'B', handle: 'b_c', role: 'r' }]);
  assert.deepEqual(out.map((g) => g.name), ['A', 'B']);
  assert.throws(() => dedupeGuests([{ name: 'X', handle: 'a_b', role: '' }, { name: 'Y', handle: 'a__b', role: '' }]), /share the slug/);
  assert.throws(() => dedupeGuests([{ name: 'Same', handle: 'one', role: '' }, { name: 'same', handle: 'two', role: '' }]), /share the name/);
});

test('every guest in src/data.ts is unique and every episode guest resolves to one guest', () => {
  const unique = dedupeGuests(guests);
  assert.equal(unique.length, guests.length, 'src/data.ts lists a guest twice');
  const known = new Set(guests.map((g) => normaliseHandle(g.handle)));
  const hostKeys = new Set(hosts.map((h) => normaliseHandle(h.handle)));
  for (const e of episodes) for (const h of handlesIn(e.guests)) {
    if (hostKeys.has(h)) continue;
    assert.ok(known.has(h), `Episode ${e.number}: @${h} has no guest entry`);
  }
  assert.equal(new Set(unique.map((g) => guestSlug(g.handle))).size, unique.length);
});

test('show note sentences are matched by guest name without rewriting them', () => {
  const text = 'Chill Pill and R2D2 open the show. Then Justin Bebis joins to talk Mosh V1. Average Joes Crypto gives his read on Q4.';
  assert.equal(sentences(text).length, 3);
  assert.deepEqual(sentencesMentioning(text, 'Justin Bebis'), ['Then Justin Bebis joins to talk Mosh V1.']);
  assert.deepEqual(sentencesMentioning('Justin then talks about AI.', 'Justin Bebis'), ['Justin then talks about AI.']);
  assert.deepEqual(guestAliases('Average Joes Crypto'), ['Average Joes Crypto']);
  assert.deepEqual(sentencesMentioning('CK, co-founder of R3ACH, joins. Then charts.', 'CK'), ['CK, co-founder of R3ACH, joins.']);
  assert.deepEqual(sentencesMentioning('Sevenfold growth.', 'Seven'), []);
});

test('topic matching uses verified topics, optionally the verified summary', () => {
  assert.equal(normaliseTopic(' Tokenized Stocks '), 'tokenised stocks');
  assert.ok(matchesHub({ topics: ['tokenized stocks'] }, { topics: ['Tokenized stocks'], summary: '' }));
  assert.ok(!matchesHub({ topics: ['macro'] }, { topics: ['AI'], summary: 'Young Crypto Voices' }));
  assert.ok(matchesHub({ topics: ['x'], summary: /Young Crypto Voices/ }, { topics: [], summary: 'joins Young Crypto Voices to ask' }));
});

test('only published articles with a date are public', () => {
  assert.equal(isPublished({ status: 'draft', published: null }), false);
  assert.equal(isPublished({ status: 'draft', published: '2026-12-21' }), false);
  assert.equal(isPublished({ status: 'published', published: null }), false);
  assert.equal(isPublished({ status: 'published', published: '2026-12-21' }), true);
});

test('small helpers', () => {
  assert.equal(hasDash('a — b'), true);
  assert.equal(hasDash('a – b'), true);
  assert.equal(hasDash('co-founder'), false);
  assert.equal(toSeconds('1:06:13'), 3973);
  assert.equal(toSeconds('25:38'), 1538);
  assert.equal(capitalise('co founder, Mosh'), 'Co founder, Mosh');
  assert.equal(decapitalise('Every Thursday'), 'every Thursday');
});

test('draft articles exist, stay drafts and carry no transcript or dashes', () => {
  const dir = join(repo, 'src/content/articles');
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
  assert.ok(files.length >= 2, 'expected at least two articles (draft or published)');
  const eps = new Map();
  for (const f of files) {
    const raw = readFileSync(join(dir, f), 'utf8');
    const a = JSON.parse(raw);
    assert.equal(`${a.slug}.json`, f);
    assert.doesNotMatch(raw, DASH, f);
    assert.equal('transcript' in a, false, f);
    assert.ok(['draft', 'published'].includes(a.status), f);
    if (a.status === 'draft') assert.equal(a.published ?? null, null, `${f}: a draft has no publish date`);
    eps.set(a.episode, f);
    // Every chapter an article points at is a real chapter of its source episode.
    const ep = JSON.parse(readFileSync(join(repo, `src/content/episodes/ep-${a.episode}.json`), 'utf8'));
    const times = new Set([...(ep.chapters ?? []), ...(ep.parts ?? []).flatMap((p) => p.chapters)].map((c) => toSeconds(String(c.time ?? c.start ?? c.timestamp))));
    for (const s of a.sections) if (s.chapter) assert.ok(times.has(toSeconds(s.chapter)), `${f}: ${s.chapter} is not a chapter of Episode ${a.episode}`);
    // Every key point is one of the episode's verified takeaways, reworded at most for dashes and hyphens.
    const flat = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const takeaways = [...(ep.takeaways ?? []), ...(ep.parts ?? []).flatMap((p) => p.takeaways)].map(flat);
    // Show notes drafts only. The segment articles R2D2 approved on 23 Dec 2026 carry Claude's own key takeaways.
    if (a.status === 'draft') for (const k of a.key_points) assert.ok(takeaways.some((t) => t.replace(/one time/g, 'one off') === flat(k) || t === flat(k)), `${f}: key point is not an episode takeaway: ${k}`);
  }
  assert.ok(eps.has('21') && eps.has('20'), 'the initial drafts cover Episodes 20 and 21');
});

test('new hub sources carry no em or en dashes', () => {
  const files = ['src/lib/hub-utils.ts', 'src/lib/topics.ts', 'src/lib/guest-pages.ts', 'src/lib/articles.ts', 'src/layouts/HubLayout.astro',
    'src/components/FooterNav.astro', 'src/components/HubCta.astro', 'src/components/RecentEpisodes.astro', 'src/styles/hubs.css',
    'src/pages/guests/index.astro', 'src/pages/guests/[slug]/index.astro', 'src/pages/topics/index.astro', 'src/pages/topics/[slug]/index.astro',
    'src/pages/articles/index.astro', 'src/pages/articles/[slug]/index.astro', 'src/content/articles/README.md',
    'src/lib/article-schema.ts', 'src/lib/guest-segments.ts', 'src/lib/discovery.ts', 'scripts/indexnow.mjs', '.github/workflows/astro.yml', '.github/workflows/auto-embed.yml',
    'tests/indexnow-cli.test.mjs', 'tests/hubs-build.test.mjs',
    ...readdirSync(join(repo, 'tests/fixtures/articles')).flatMap((d) => readdirSync(join(repo, 'tests/fixtures/articles', d)).map((f) => `tests/fixtures/articles/${d}/${f}`))];
  for (const f of files) assert.doesNotMatch(readFileSync(join(repo, f), 'utf8'), DASH, f);
});

// F-02: speaker attribution for show notes sentences and takeaways.
const P = (key, ...names) => ({ key, names });
const EP19 = [P('justinbebis', 'Justin Bebis', 'Justin'), P('stevenvinyl', 'Steven Vinyl', 'Steven'), P('ripchillpill', 'Chill Pill'), P('r2d2zen', 'R2D2')];
const EP09 = [P('mil_itia', 'Drew'), P('nftboi_', 'NFTboi'), P('justinbebis', 'Justin Bebis', 'Justin')];
const EP20 = [P('sevenonchain', 'Seven'), P('chewie_xo', 'Chewie'), P('ripchillpill', 'Chill Pill'), P('r2d2zen', 'R2D2')];

test('speakerOf: the subject is the first person named, never someone named later', () => {
  assert.deepEqual(speakerOf('Steven Vinyl explains how the Mosh launch video was made: Justin Bebis came up with the idea.', EP19), { kind: 'own', key: 'stevenvinyl' });
  assert.deepEqual(speakerOf('Justin calls V1 landing on the beach.', EP19), { kind: 'own', key: 'justinbebis' });
  assert.deepEqual(speakerOf('The core idea is who gets the cheapest tokens. Justin says this stops snipers.', EP19), { kind: 'own', key: 'justinbebis' });
  assert.deepEqual(speakerOf('In the Hood special: Justin Bebis and Steven Vinyl of Mosh walk through Mosh V1 live.', EP19), { kind: 'joint', keys: ['justinbebis', 'stevenvinyl'] });
  assert.deepEqual(speakerOf('Then Seven, co-founder and CEO of CoConnect, and Chewie, founder of ChewieTech, join to explain.', EP20), { kind: 'joint', keys: ['sevenonchain', 'chewie_xo'] });
  assert.deepEqual(speakerOf('The guests see the quantum threat to Bitcoin as a long-term risk.', EP20), { kind: 'group' });
  assert.equal(speakerOf('Umia\'s decision markets let holders trade conditional versions of a token.', EP09), null);
  assert.deepEqual(speakerOf('SlopCash lets a project attach a budget, which Drew says avoids low-value submissions.', EP09), { kind: 'own', key: 'mil_itia' });
  // A lower case "seven" is a number, not the guest.
  assert.equal(speakerOf('There were seven launches this week.', EP20), null);
});

test('splitClauses gives each person their own clause, and keeps appositive lists whole', () => {
  const s = 'Drew explains SlopCash, which attaches budgets to code repositories and pays only for contributions that get merged, and NFTboi explains how Umia runs its token auction and uses decision markets so holders can price major changes.';
  const names = EP09.flatMap((p) => p.names);
  assert.deepEqual(splitClauses(s, names), [
    'Drew explains SlopCash, which attaches budgets to code repositories and pays only for contributions that get merged.',
    'NFTboi explains how Umia runs its token auction and uses decision markets so holders can price major changes.',
  ]);
  assert.deepEqual(speakerOf(splitClauses(s, names)[1], EP09), { kind: 'own', key: 'nftboi_' });
  const joint = 'Then Seven, co-founder and CEO of CoConnect, and Chewie, founder of ChewieTech, join to explain why building is easy and business is the hard part.';
  assert.deepEqual(splitClauses(joint, EP20.flatMap((p) => p.names)), [joint]);
  assert.deepEqual(splitClauses('Justin then talks about Robinhood.', names), ['Justin then talks about Robinhood.']);
});

test('F-07 ukSpelling covers the inherited US forms and leaves everything else alone', () => {
  assert.equal(ukSpelling('Tokenized stocks and tokenization'), 'Tokenised stocks and tokenisation');
  assert.equal(ukSpelling('the legal gray area'), 'the legal grey area');
  assert.equal(ukSpelling('an analog world, at the center'), 'an analogue world, at the centre');
  assert.equal(ukSpelling('Bitcoin washout analogs'), 'Bitcoin washout analogues');
  assert.equal(ukSpelling('Analogs of 2022'), 'Analogues of 2022');
  assert.equal(ukSpelling('https://chillwithr2.com/episodes/ep-04-onchain-financial-rails/'), 'https://chillwithr2.com/episodes/ep-04-onchain-financial-rails/');
  assert.equal(ukSpelling(ukSpelling('tokenized')), 'tokenised');
});
