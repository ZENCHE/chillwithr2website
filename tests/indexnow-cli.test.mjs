// F-12 and F-13: the IndexNow command line validates every option before any network request,
// file read or write, and an automated embed plus deploy submits each URL once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { run, parseArgs, CliError, distUrls, ALWAYS, KEY } from '../scripts/indexnow.mjs';

const repo = new URL('..', import.meta.url).pathname;
const SITE = 'https://chillwithr2.com';
const EP = (s) => `${SITE}/episodes/${s}/`;
const sitemap = (entries) => `<?xml version="1.0"?><urlset>${entries.map(([loc, lastmod]) => `<url><loc>${loc}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`).join('')}</urlset>`;

// A fake build: every filesystem and network call is recorded, nothing touches disk or the internet.
function mocks({ files = {}, stdin = '' } = {}) {
  const calls = { fetch: [], reads: [], writes: [], logs: [], errors: [] };
  const fs = {
    'dist/sitemap-pages.xml': sitemap([[`${SITE}/`, '2026-12-21'], [`${SITE}/episodes/`, '2026-12-21'], [EP('ep-20-x'), '2026-12-20'], [`${SITE}/guests/ruto/`, '2026-12-21']]),
    'dist/sitemap-videos.xml': sitemap([[EP('ep-20-x')]]),
    ...files,
  };
  const deps = {
    fetch: async (url, init) => { calls.fetch.push({ url, init }); return { status: 202, ok: true, text: async () => '' }; },
    existsSync: (p) => { calls.reads.push(p); return Object.hasOwn(fs, p); },
    readFileSync: (p) => { calls.reads.push(p); if (!Object.hasOwn(fs, p)) throw new Error(`ENOENT ${p}`); return fs[p]; },
    writeFileSync: (p, d) => { calls.writes.push({ path: p, data: d }); },
    readStdin: async () => stdin,
    log: (...a) => calls.logs.push(a.join(' ')),
    warn: (...a) => calls.logs.push(a.join(' ')),
    error: (...a) => calls.errors.push(a.join(' ')),
  };
  return { deps, calls };
}

const MALFORMED_OUT = [
  ['missing', ['--dist', 'dist', '--out']],
  ['empty', ['--dist', 'dist', '--out', '']],
  ['whitespace only', ['--dist', 'dist', '--out', '  ']],
  ['adjacent option', ['--dist', 'dist', '--out', '--since', '2026-12-21']],
  ['short option as value', ['--dist', 'dist', '--out', '-']],
  // Re-audit 2: the effective (trimmed) value is validated, so padding cannot hide an option.
  ['space padded long option', ['--dist', 'dist', '--out', '  --since  ']],
  ['space padded short option', ['--dist', 'dist', '--out', ' -x']],
  ['tab padded short option', ['--dist', 'dist', '--out', '\t-x']],
  ['space padded --out', ['--dist', 'dist', '--out', ' --out']],
  ['padded option after a remote --changed-from', ['--dist', 'dist', '--changed-from', `${SITE}/sitemap-pages.xml`, '--out', '  --since  ']],
];

for (const [name, argv] of MALFORMED_OUT) {
  test(`F-12 --out ${name} fails closed: exit 1, zero submissions, no reads, no writes`, async () => {
    const { deps, calls } = mocks();
    const code = await run(argv, deps);
    assert.equal(code, 1);
    assert.equal(calls.fetch.length, 0, 'no network request and no submission');
    assert.equal(calls.writes.length, 0, 'no file written');
    assert.equal(calls.reads.length, 0, 'nothing read before validation');
    assert.match(calls.errors.join('\n'), /--out needs/);
    assert.throws(() => parseArgs(argv), CliError);
  });
}

test('F-12 --out with --changed-from URL and a malformed --out still never fetches', async () => {
  const { deps, calls } = mocks();
  assert.equal(await run(['--dist', 'dist', '--changed-from', `${SITE}/sitemap-pages.xml`, '--out'], deps), 1);
  assert.equal(calls.fetch.length, 0);
  assert.equal(calls.writes.length, 0);
});

test('F-12 valid --out list.txt writes the list and submits nothing', async () => {
  const { deps, calls } = mocks();
  assert.equal(await run(['--dist', 'dist', '--out', 'list.txt'], deps), 0);
  assert.equal(calls.fetch.length, 0, 'output only: zero submissions');
  assert.equal(calls.writes.length, 1);
  assert.equal(calls.writes[0].path, 'list.txt');
  const urls = calls.writes[0].data.trim().split('\n');
  for (const u of ALWAYS) assert.ok(urls.includes(u), u);
  assert.ok(urls.includes(`${SITE}/guests/ruto/`));
  assert.equal(new Set(urls).size, urls.length);
});

test('F-12 a padded valid --out is trimmed and written to the effective filename', async () => {
  const { deps, calls } = mocks();
  assert.equal(await run(['--dist', 'dist', '--out', '  list.txt\t'], deps), 0);
  assert.equal(calls.fetch.length, 0);
  assert.equal(calls.writes.length, 1);
  assert.equal(calls.writes[0].path, 'list.txt');
});

test('F-12 non-string programmatic option values are rejected, not coerced', async () => {
  for (const v of [null, 42, {}]) {
    const { deps, calls } = mocks();
    assert.equal(await run(['--dist', 'dist', '--out', v], deps), 1, String(v));
    assert.equal(calls.fetch.length + calls.writes.length + calls.reads.length, 0, String(v));
  }
});

test('F-12 other option values are validated before anything runs', async () => {
  const bad = [
    ['--dist', 'dist', '--since'],
    ['--dist', 'dist', '--since', ''],
    ['--dist', 'dist', '--since', '2026-02-30'],
    ['--dist', 'dist', '--since', '--out', 'x.txt'],
    ['--dist', 'dist', '--changed-from'],
    ['--dist', 'dist', '--changed-from', '   '],
    ['--dist', 'dist', '--changed-from', '--out', 'x.txt'],
    ['--dist', 'dist', '--include'],
    ['--dist', 'dist', '--include', 'https://example.com/'],
    ['--dist', 'dist', '--out', 'a.txt', '--out', 'b.txt'],
    ['--dist', 'dist', '--bogus', 'x'],
    ['--dist', 'dist', 'other', '--out', 'x.txt'],
    ['--dist', '  ', '--out', 'x.txt'],
    ['--all', '--out', 'x.txt'],
    ['--out', 'x.txt'],
    [],
  ];
  for (const argv of bad) {
    const { deps, calls } = mocks();
    assert.equal(await run(argv, deps), 1, JSON.stringify(argv));
    assert.equal(calls.fetch.length + calls.writes.length + calls.reads.length, 0, JSON.stringify(argv));
  }
});

test('F-12 --since and --changed-from still filter, and a plain URL list submits once', async () => {
  let m = mocks({ files: { 'live.xml': sitemap([[`${SITE}/`, '2026-12-21'], [`${SITE}/episodes/`, '2026-12-21'], [EP('ep-20-x'), '2026-12-20']]) } });
  assert.equal(await run(['--dist', 'dist', '--changed-from', 'live.xml', '--out', 'o.txt'], m.deps), 0);
  assert.deepEqual(m.calls.writes[0].data.trim().split('\n'), [`${SITE}/guests/ruto/`, ...ALWAYS]);
  assert.equal(m.calls.fetch.length, 0);
  m = mocks();
  assert.equal(await run(['--dist', 'dist', '--since', '2026-12-21', '--out', 'o.txt'], m.deps), 0);
  assert.equal(m.calls.writes[0].data.includes('ep-20-x'), false);
  m = mocks();
  assert.equal(await run([`${SITE}/a/`, `${SITE}/a/`], m.deps), 0);
  assert.equal(m.calls.fetch.length, 1);
  assert.deepEqual(JSON.parse(m.calls.fetch[0].init.body).urlList, [`${SITE}/a/`]);
  m = mocks({ stdin: `${SITE}/b/\n${SITE}/c/\n` });
  assert.equal(await run(['-'], m.deps), 0);
  assert.deepEqual(JSON.parse(m.calls.fetch[0].init.body).urlList, [`${SITE}/b/`, `${SITE}/c/`]);
  assert.equal(JSON.parse(m.calls.fetch[0].init.body).key, KEY);
});

// F-13: auto-embed hands its URLs to the deploy workflow, which submits once after deploying.
const wf = (f) => readFileSync(join(repo, '.github/workflows', f), 'utf8');

test('F-13 auto-embed.yml never submits to IndexNow itself; astro.yml is the single owner', () => {
  const embedWf = wf('auto-embed.yml');
  const deployWf = wf('astro.yml');
  const scriptRuns = (text) => text.split('\n').filter((l) => /node scripts\/indexnow\.mjs/.test(l) && !/^\s*#/.test(l));
  assert.deepEqual(scriptRuns(embedWf), [], 'auto-embed runs no IndexNow command');
  assert.doesNotMatch(embedWf, /api\.indexnow\.org|Ping IndexNow/);
  assert.match(embedWf, /URLS: \$\{\{ steps\.embed\.outputs\.urls \}\}/);
  assert.match(embedWf, /gh workflow run astro\.yml --ref main -f indexnow_urls="\$URLS"/);
  // astro.yml: one submission, in the post deploy job, reading the list the build wrote.
  const submits = scriptRuns(deployWf).filter((l) => !/--out/.test(l));
  assert.deepEqual(submits.map((l) => l.trim()), ['node scripts/indexnow.mjs - < indexnow-urls.txt']);
  assert.match(deployWf, /indexnow_urls:\n(?:\s+.*\n)*?\s+type: string/);
  assert.match(deployWf, /INDEXNOW_INCLUDE: \$\{\{ inputs\.indexnow_urls \}\}/);
  assert.match(deployWf, /--include "\$INDEXNOW_INCLUDE" --out indexnow-urls\.txt/);
  assert.doesNotMatch(deployWf.replace(/^.*INDEXNOW_INCLUDE: .*$/m, ''), /\$\{\{\s*inputs\.indexnow_urls\s*\}\}/, 'input only via env');
});

test('F-13 simulated embed then deploy: one submission, each URL once, changed episode covered', async () => {
  // 1. auto-embed output (episode page, archive, homepage), exactly as the workflow passes it on.
  const changed = EP('ep-20-x');
  const embedUrls = [changed, `${SITE}/episodes/`, `${SITE}/`].join('\n');
  // 2. The deploy build lists changes against the live sitemap. Same day embed: the episode
  //    lastmod already matches, so only --include keeps the changed episode covered.
  const live = sitemap([[`${SITE}/`, '2026-12-21'], [`${SITE}/episodes/`, '2026-12-21'], [changed, '2026-12-20'], [`${SITE}/guests/ruto/`, '2026-12-21']]);
  const m = mocks({ files: { 'live.xml': live } });
  assert.equal(await run(['--dist', 'dist', '--changed-from', 'live.xml', '--include', embedUrls, '--out', 'indexnow-urls.txt'], m.deps), 0);
  assert.equal(m.calls.fetch.length, 0, 'the build job never submits');
  const list = m.calls.writes[0].data;
  // 3. The post deploy job submits the file once. The auto-embed workflow submits nothing.
  const sub = mocks({ stdin: list });
  assert.equal(await run(['-'], sub.deps), 0);
  const posts = [...m.calls.fetch, ...sub.calls.fetch];
  assert.equal(posts.length, 1, 'exactly one IndexNow request across both workflows');
  const sent = JSON.parse(posts[0].init.body).urlList;
  assert.equal(new Set(sent).size, sent.length, 'no URL sent twice');
  for (const u of [changed, ...ALWAYS]) assert.equal(sent.filter((x) => x === u).length, 1, u);
});

test('F-13 auto-embed bumps the episode updated date, so the deploy diff sees it even without --include', () => {
  // The real fixture flow is covered in auto-embed.test.mjs; here: a changed lastmod alone is picked up.
  const fs = { existsSync: () => true, readFileSync: (p) => (p.endsWith('sitemap-pages.xml') ? sitemap([[EP('ep-20-x'), '2026-12-22'], [`${SITE}/`, '2026-12-21']]) : '') };
  const urls = distUrls('dist', { previous: sitemap([[EP('ep-20-x'), '2026-12-20'], [`${SITE}/`, '2026-12-21']]) }, fs);
  assert.ok(urls.includes(EP('ep-20-x')));
});
