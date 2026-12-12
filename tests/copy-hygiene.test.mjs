import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { SITE_DESCRIPTION, pageDates } from '../src/site-config.ts';

const repo = new URL('..', import.meta.url).pathname;
const content = (n) => JSON.parse(readFileSync(join(repo, `src/content/episodes/ep-${n}.json`), 'utf8'));
const toSeconds = (t) => String(t).split(':').map(Number).reduce((a, n) => a * 60 + n, 0);

// Built from fragments so this file does not match its own search.
// The public @R2D2zen X handle is allowed (restored on owner request, 12 Dec 2026); only its email forms are blocked.
export const BLOCKED = [['buch', 'arest'], ['rom', 'ania'], ['r2d2', 'zen[a-z0-9._%+-]*@'], ['ajla', 'web3']].map((p) => p.join(''));

test('tracked files carry no location or personal identifiers', (t) => {
  const r = spawnSync('git', ['grep', '-nIi', '-E', BLOCKED.join('|'), '--', '.'], { cwd: repo, encoding: 'utf8' });
  if (r.error) return t.skip('git not available');
  assert.equal(r.stdout, '', r.stdout);
});

test('no em or en dashes in episode data, overrides or page copy sources', () => {
  const files = [
    ...readdirSync(join(repo, 'src/content/episodes')).filter((f) => f.endsWith('.json')).map((f) => join('src/content/episodes', f)),
    'scripts/episode-overrides.json', 'src/site-config.ts', 'src/lib/pages.ts', 'src/pages/index.astro', 'src/pages/episodes/index.astro',
  ];
  for (const f of files) assert.doesNotMatch(readFileSync(join(repo, f), 'utf8'), new RegExp('[\\u2013\\u2014]'), f);
});

test('Ep 11 no longer uses the word paid in metadata, summary or chapters', () => {
  assert.doesNotMatch(JSON.stringify(content('11')), /\bpaid\b/i);
  assert.match(content('11').meta_description, /compensated token mentions/);
});

test('Ep 19 key answer points at a real Part 2 chapter and both IDs are intact', () => {
  const p2 = content('19').parts[1];
  assert.ok(p2.chapters.some((c) => toSeconds(c.time) === toSeconds(p2.key_answer.time)));
  assert.deepEqual(content('19').parts.map((p) => p.youtube_id), ['FioQCDSvzGg', 'qIvs1olDPTc']);
  assert.deepEqual(content('18').parts.map((p) => p.youtube_id), ['ReS7vIQRWmU', '8t7ojKRikzw']);
});

test('updated dates are real dates and never before the show date', () => {
  const data = readFileSync(join(repo, 'src/data.ts'), 'utf8');
  for (const f of readdirSync(join(repo, 'src/content/episodes')).filter((f) => /^ep-\d{2}\.json$/.test(f))) {
    const n = f.slice(3, 5); const c = content(n);
    if (!c.updated) continue;
    const show = data.match(new RegExp(`number: '${n}',[\\s\\S]*?dateTime: '(\\d{4}-\\d{2}-\\d{2})'`))[1];
    assert.match(c.updated, /^\d{4}-\d{2}-\d{2}$/, f);
    assert.ok(c.updated >= show, `${f}: updated ${c.updated} before show ${show}`);
  }
  for (const d of Object.values(pageDates)) assert.match(d, /^\d{4}-\d{2}-\d{2}$/);
});

test('homepage copy follows the audit: no duplicate eyebrow, archive link in the hero', () => {
  const home = readFileSync(join(repo, 'src/pages/index.astro'), 'utf8');
  assert.doesNotMatch(home, /HOME OF CHILL WITH R2/);
  assert.match(home, /<div class="hero-actions">[\s\S]*href="\/episodes\/">All episodes/);
  assert.match(SITE_DESCRIPTION, /tokenised stocks/);
});
