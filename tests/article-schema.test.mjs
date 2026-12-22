// F-09: article dates must be real calendar dates before they reach the sitemap or JSON-LD.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { articleFileSchema } from '../src/lib/article-schema.ts';
import { isCalendarDate, latestDate, partForChapters, chaptersBetween, ukSpelling } from '../src/lib/hub-utils.ts';
import { isCalendarDate as cliCalendarDate } from '../scripts/indexnow.mjs';

const repo = new URL('..', import.meta.url).pathname;
const base = JSON.parse(readFileSync(join(repo, 'tests/fixtures/articles/one-published/fixture-published-guide.json'), 'utf8'));

test('isCalendarDate accepts real dates and rejects impossible ones', () => {
  for (const d of ['2026-12-21', '2026-02-28', '2028-02-29', '2026-12-31']) { assert.equal(isCalendarDate(d), true, d); assert.equal(cliCalendarDate(d), true, d); }
  for (const d of ['2026-12-32', '2026-02-30', '2026-02-29', '2026-13-01', '2026-00-10', '2026-1-01', '26-12-21', '2026-12-21T00:00:00Z', '']) { assert.equal(isCalendarDate(d), false, d); assert.equal(cliCalendarDate(d), false, d); }
});

test('the article schema rejects impossible published and updated dates', () => {
  assert.equal(articleFileSchema.safeParse(base).success, true);
  for (const field of ['published', 'updated']) {
    for (const bad of ['2026-12-32', '2026-02-30', '2026-13-01']) {
      const r = articleFileSchema.safeParse({ ...base, [field]: bad });
      assert.equal(r.success, false, `${field} ${bad}`);
      assert.match(JSON.stringify(r.error.issues), /real calendar date/);
    }
  }
  assert.equal(articleFileSchema.safeParse({ ...base, status: 'draft', published: null }).success, true);
});

test('every article and fixture in the repo has valid dates', () => {
  const dirs = [join(repo, 'src/content/articles'), ...readdirSync(join(repo, 'tests/fixtures/articles')).map((d) => join(repo, 'tests/fixtures/articles', d))];
  for (const dir of dirs) for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const r = articleFileSchema.safeParse(JSON.parse(readFileSync(join(dir, f), 'utf8')));
    assert.equal(r.success, true, `${dir}/${f}: ${JSON.stringify(r.error?.issues)}`);
  }
});

test('hub helpers: latest date, cited part, segment chapters and UK spelling', () => {
  assert.equal(latestDate('2026-12-01', undefined, '2026-12-21', null, '2026-11-30'), '2026-12-21');
  const parts = [{ chapters: [{ seconds: 0 }, { seconds: 100 }] }, { chapters: [{ seconds: 0 }, { seconds: 726 }, { seconds: 1333 }] }];
  assert.equal(partForChapters(parts, [1333, 726]), 1);
  assert.equal(partForChapters(parts, [100]), 0);
  assert.equal(partForChapters(parts, [0]), 0, 'a tie goes to the first cited part');
  assert.equal(partForChapters(parts, [999]), -1);
  assert.deepEqual(chaptersBetween([{ seconds: 1 }, { seconds: 5 }, { seconds: 9 }], 5, 9), [{ seconds: 5 }]);
  assert.deepEqual(chaptersBetween([{ seconds: 1 }, { seconds: 5 }, { seconds: 9 }], 5), [{ seconds: 5 }, { seconds: 9 }]);
  assert.equal(ukSpelling('Tokenized stocks and tokenization'), 'Tokenised stocks and tokenisation');
  assert.equal(ukSpelling('tokenizes, tokenizing'), 'tokenises, tokenising');
});

test('hero_image is optional and accepts a path under /articles/images/ with alt and optional size', () => {
  assert.equal(articleFileSchema.safeParse(base).success, true);
  assert.equal(articleFileSchema.safeParse({ ...base, hero_image: { src: '/articles/images/fixture.webp', alt: 'A test image' } }).success, true);
  assert.equal(articleFileSchema.safeParse({ ...base, hero_image: { src: '/articles/images/fixture.png', alt: 'A test image', width: 1600, height: 900 } }).success, true);
});

test('hero_image rejects paths outside /articles/images/, missing alt, bad sizes and unknown keys', () => {
  for (const src of ['/assets/fixture.webp', 'articles/images/fixture.webp', '/articles/images/../fixture.webp', '/articles/images/Fixture.webp', '/articles/images/fixture.svg', '/articles/images/sub/fixture.webp', 'https://example.com/fixture.webp']) {
    assert.equal(articleFileSchema.safeParse({ ...base, hero_image: { src, alt: 'A test image' } }).success, false, src);
  }
  assert.equal(articleFileSchema.safeParse({ ...base, hero_image: { src: '/articles/images/fixture.webp' } }).success, false, 'alt required');
  assert.equal(articleFileSchema.safeParse({ ...base, hero_image: { src: '/articles/images/fixture.webp', alt: '' } }).success, false, 'alt not empty');
  assert.equal(articleFileSchema.safeParse({ ...base, hero_image: { src: '/articles/images/fixture.webp', alt: 'A test image', width: 0 } }).success, false, 'width positive');
  assert.equal(articleFileSchema.safeParse({ ...base, hero_image: { src: '/articles/images/fixture.webp', alt: 'A test image', caption: 'x' } }).success, false, 'unknown key');
});
