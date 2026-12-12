import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const repo = new URL('..', import.meta.url).pathname;
const script = join(repo, 'scripts/sync-episodes.mjs');
const content = (n) => JSON.parse(readFileSync(join(repo, `src/content/episodes/ep-${n}.json`), 'utf8'));
const EP19 = ['FioQCDSvzGg', 'qIvs1olDPTc'];
const EP18 = ['ReS7vIQRWmU', '8t7ojKRikzw'];

// A draft looks like the live page minus anything the pipeline adds later (IDs, durations, updated).
const draftOf = (page) => {
  const d = structuredClone(page);
  delete d.youtube_id; delete d.updated;
  if (d.parts) d.parts = d.parts.map(({ youtube_id, duration, ...rest }) => rest);
  return d;
};

function setup({ drafts = {}, live = {}, overrides = { episodes: {} } } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'cr2-sync-'));
  const src = join(dir, 'drafts'); const out = join(dir, 'out');
  mkdirSync(src); mkdirSync(out);
  for (const [n, d] of Object.entries(drafts)) writeFileSync(join(src, `ep-${n}.json`), JSON.stringify(d, null, 2));
  for (const [n, d] of Object.entries(live)) writeFileSync(join(out, `ep-${n}.json`), JSON.stringify(d, null, 2) + '\n');
  const ov = join(dir, 'overrides.json');
  writeFileSync(ov, JSON.stringify(overrides));
  const run = (...args) => spawnSync(process.execPath, [script, src, '--out', out, ...args], {
    encoding: 'utf8',
    env: { ...process.env, EPISODES_OVERRIDES: ov, EPISODES_REDACTIONS: join(dir, 'none.json'), SYNC_DATE: '2026-12-31', EPISODE_ONLY: '' },
  });
  const read = (n) => JSON.parse(readFileSync(join(out, `ep-${n}.json`), 'utf8'));
  const raw = (n) => readFileSync(join(out, `ep-${n}.json`), 'utf8');
  return { run, read, raw, out };
}

test('re-sync from drafts without IDs keeps the live Ep 18 and Ep 19 part IDs', () => {
  const t = setup({ drafts: { 18: draftOf(content('18')), 19: draftOf(content('19')) }, live: { 18: content('18'), 19: content('19') } });
  const r = t.run();
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(t.read('19').parts.map((p) => p.youtube_id), EP19);
  assert.deepEqual(t.read('18').parts.map((p) => p.youtube_id), EP18);
  // Durations already on the live parts are carried forward too.
  assert.deepEqual(t.read('19').parts.map((p) => p.duration), content('19').parts.map((p) => p.duration));
});

test('an unchanged re-sync is byte-identical and keeps the existing updated date', () => {
  const t = setup({ drafts: { 19: draftOf(content('19')) }, live: { 19: content('19') } });
  const before = JSON.stringify(content('19'), null, 2) + '\n';
  assert.equal(t.run().status, 0);
  assert.equal(t.raw('19'), before);
  assert.equal(t.read('19').updated, content('19').updated);
});

test('a real content change stamps updated with the sync date', () => {
  const d = draftOf(content('19')); d.summary = d.summary + ' Edited.';
  const t = setup({ drafts: { 19: d }, live: { 19: content('19') } });
  assert.equal(t.run().status, 0);
  assert.equal(t.read('19').updated, '2026-12-31');
  assert.deepEqual(t.read('19').parts.map((p) => p.youtube_id), EP19);
});

test('a draft that names a different ID never overwrites the live one', () => {
  const d = draftOf(content('19')); d.parts[0].youtube_id = 'AAAAAAAAAAA';
  const t = setup({ drafts: { 19: d }, live: { 19: content('19') } });
  const before = t.raw('19');
  const r = t.run();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /already has youtube id FioQCDSvzGg.*Not overwriting/);
  assert.equal(t.raw('19'), before);
});

test('an override that disagrees with the live part ID is refused', () => {
  const t = setup({ drafts: { 19: draftOf(content('19')) }, live: { 19: content('19') }, overrides: { episodes: { 19: { parts: { 2: { youtube_id: 'BBBBBBBBBBB' } } } } } });
  const before = t.raw('19');
  const r = t.run();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /part 2: the page already has youtube id qIvs1olDPTc/);
  assert.equal(t.raw('19'), before);
});

test('a draft without parts cannot wipe a split page', () => {
  const d = draftOf(content('19')); const { parts, ...single } = d;
  single.takeaways = parts[0].takeaways; single.chapters = parts[0].chapters;
  const t = setup({ drafts: { 19: single }, live: { 19: content('19') } });
  const before = t.raw('19');
  const r = t.run();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /would remove youtube id FioQCDSvzGg, qIvs1olDPTc/);
  assert.equal(t.raw('19'), before);
});

test('a draft with fewer parts cannot drop a part ID', () => {
  const d = draftOf(content('19')); d.parts = d.parts.slice(0, 1);
  const t = setup({ drafts: { 19: d }, live: { 19: content('19') } });
  const r = t.run();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /part 2 but the draft has only 1 parts/);
});

test('part overrides fill a missing part ID (keyed object or array)', () => {
  const live = structuredClone(content('19')); delete live.parts[1].youtube_id;
  for (const parts of [{ 2: { youtube_id: EP19[1] } }, [{}, { youtube_id: EP19[1] }]]) {
    const t = setup({ drafts: { 19: draftOf(content('19')) }, live: { 19: live }, overrides: { episodes: { 19: { parts } } } });
    const r = t.run();
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(t.read('19').parts.map((p) => p.youtube_id), EP19);
  }
});

test('a brand new split episode takes its part IDs from overrides', () => {
  const t = setup({ drafts: { 19: draftOf(content('19')) }, overrides: { episodes: { 19: { parts: { 1: { youtube_id: EP19[0] }, 2: { youtube_id: EP19[1] } } } } } });
  const r = t.run();
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(t.read('19').parts.map((p) => p.youtube_id), EP19);
  assert.equal(t.read('19').updated, undefined);
});

test('a part override for a part that does not exist fails clearly', () => {
  const t = setup({ drafts: { 19: draftOf(content('19')) }, overrides: { episodes: { 19: { parts: { 3: { youtube_id: EP19[0] } } } } } });
  const r = t.run();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /part override "3" does not match a part/);
});

test('single-video pages keep their live ID when the draft has none', () => {
  const t = setup({ drafts: { 17: draftOf(content('17')) }, live: { 17: content('17') } });
  assert.equal(t.run().status, 0);
  assert.equal(t.read('17').youtube_id, content('17').youtube_id);
});

test('--episode syncs one episode and leaves the others untouched', () => {
  const d17 = draftOf(content('17')); d17.summary += ' Changed.';
  const t = setup({ drafts: { 17: d17, 19: draftOf(content('19')) }, live: { 17: content('17'), 19: content('19') } });
  const before17 = t.raw('17');
  const r = t.run('--episode', '19');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /synced ep-19\.json/);
  assert.doesNotMatch(r.stdout, /ep-17/);
  assert.equal(t.raw('17'), before17);
  assert.equal(t.run('--episode=17').status, 0);
  assert.notEqual(t.raw('17'), before17);
});

test('--episode for a missing draft fails and writes nothing', () => {
  const t = setup({ drafts: { 19: draftOf(content('19')) } });
  const r = t.run('--episode', '20');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no draft .* for --episode 20/);
  assert.equal(existsSync(join(t.out, 'ep-19.json')), false);
});

test('repo overrides hold the same part IDs as the live Ep 18 and Ep 19 pages', () => {
  const ov = JSON.parse(readFileSync(join(repo, 'scripts/episode-overrides.json'), 'utf8')).episodes;
  for (const [n, ids] of [['18', EP18], ['19', EP19]]) {
    assert.deepEqual(content(n).parts.map((p) => p.youtube_id), ids);
    assert.deepEqual(Object.values(ov[n].parts).map((p) => p.youtube_id), ids);
  }
});
