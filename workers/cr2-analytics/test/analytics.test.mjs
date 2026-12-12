import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker, { allowedOrigins } from '../src/index.ts';
import { RETENTION_DAYS } from '../src/schema.ts';

const MIGRATION = readFileSync(new URL('../migrations/0001_create_cr2_web_events.sql', import.meta.url), 'utf8');
const SITE = 'https://chillwithr2.com';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36';

// Minimal D1 adapter over node:sqlite so the real migration and real SQL are exercised.
function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(MIGRATION);
  return {
    db,
    prepare(sql) {
      let values = [];
      const stmt = {
        bind(...v) { values = v; return stmt; },
        async run() { return db.prepare(sql).run(...values); },
      };
      return stmt;
    },
  };
}

function setup(envOverrides = {}) {
  const DB = d1();
  const env = { DB, ENVIRONMENT: 'production', ALLOWED_ORIGINS: 'https://chillwithr2.com,https://www.chillwithr2.com', ORIGIN: '', ...envOverrides };
  const pending = [];
  const ctx = { waitUntil(p) { pending.push(p); } };
  const rows = async () => { await Promise.all(pending); return DB.db.prepare('SELECT * FROM cr2_web_events ORDER BY id').all(); };
  return { env, ctx, rows, DB };
}

function beacon(body, headers = {}) {
  return new Request('https://analytics.chillwithr2.com/', {
    method: 'POST',
    headers: { Origin: SITE, 'Content-Type': 'text/plain;charset=UTF-8', 'User-Agent': UA, 'CF-Connecting-IP': '203.0.113.7', ...headers },
    body: JSON.stringify(body),
  });
}

const pageview = { event_type: 'pageview', path: '/Episodes', utm_source: 'YouTube', utm_medium: 'description', utm_campaign: 'ep19', utm_content: 'p1', referer_host: 'www.youtube.com' };

test('the migration creates cr2_web_events with no IP, user agent or cookie columns', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(MIGRATION);
  db.exec(MIGRATION); // idempotent
  const cols = db.prepare("SELECT name FROM pragma_table_info('cr2_web_events')").all().map((c) => c.name);
  assert.deepEqual(cols, ['id', 'ts', 'event_type', 'path', 'go_slug', 'ref_page', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'referer_host', 'country', 'device_type', 'http_status']);
  for (const banned of ['ip', 'ip_address', 'user_agent', 'ua', 'cookie', 'visitor_id', 'session_id']) assert.equal(cols.includes(banned), false);
  assert.throws(() => db.prepare("INSERT INTO cr2_web_events (ts, event_type, path, device_type) VALUES (1, 'evil', '/', 'desktop')").run());
  assert.throws(() => db.prepare("INSERT INTO cr2_web_events (ts, event_type, path, device_type) VALUES (1, 'pageview', '/', 'toaster')").run());
});

test('a site beacon is written to D1 with cleaned values and no IP or user agent', async () => {
  const { env, ctx, rows } = setup();
  const res = await worker.fetch(beacon(pageview), env, ctx);
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('access-control-allow-origin'), SITE);
  const [row] = await rows();
  assert.equal(row.event_type, 'pageview');
  assert.equal(row.path, '/episodes/');
  assert.equal(row.utm_source, 'youtube');
  assert.equal(row.utm_campaign, 'ep19');
  assert.equal(row.referer_host, 'youtube.com');
  assert.equal(row.device_type, 'desktop');
  assert.equal(row.country, 'XX');
  assert.ok(Math.abs(row.ts - Date.now() / 1000) < 60);
  const flat = JSON.stringify(row);
  assert.equal(flat.includes('203.0.113.7'), false);
  assert.equal(flat.includes('Chrome'), false);
});

test('DNT, GPC, bots, prefetch and malformed beacons are never written', async () => {
  const cases = [
    beacon(pageview, { DNT: '1' }),
    beacon(pageview, { 'Sec-GPC': '1' }),
    beacon(pageview, { 'User-Agent': 'Googlebot/2.1' }),
    beacon(pageview, { 'Sec-Purpose': 'prefetch' }),
    beacon({ event_type: 'evil', path: '/' }),
    new Request('https://analytics.chillwithr2.com/', { method: 'POST', headers: { Origin: SITE, 'User-Agent': UA }, body: '{nope' }),
    new Request('https://analytics.chillwithr2.com/', { method: 'POST', headers: { Origin: SITE, 'User-Agent': UA }, body: 'x'.repeat(5000) }),
  ];
  for (const req of cases) {
    const { env, ctx, rows } = setup();
    assert.equal((await worker.fetch(req, env, ctx)).status, 204);
    assert.equal((await rows()).length, 0);
  }
});

test('beacons from foreign or localhost origins are not stored in production', async () => {
  for (const origin of ['https://evil.example', 'http://localhost:4321', '']) {
    const { env, ctx, rows } = setup();
    const res = await worker.fetch(beacon(pageview, { Origin: origin }), env, ctx);
    assert.equal(res.status, 204);
    assert.equal(res.headers.get('access-control-allow-origin'), null);
    assert.equal((await rows()).length, 0, origin);
  }
  assert.deepEqual(allowedOrigins({ ENVIRONMENT: 'production', ALLOWED_ORIGINS: 'https://chillwithr2.com,http://localhost:4321' }), ['https://chillwithr2.com']);
  assert.ok(allowedOrigins({ ENVIRONMENT: 'development' }).includes('http://localhost:4321'));
});

test('GET /go/mosh redirects and logs an outbound click', async () => {
  const { env, ctx, rows } = setup();
  const res = await worker.fetch(new Request('https://analytics.chillwithr2.com/go/mosh/?ref=footer&utm_source=x', { headers: { 'User-Agent': UA } }), env, ctx);
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), 'https://mosh.trade');
  const [row] = await rows();
  assert.equal(row.event_type, 'outbound_click');
  assert.equal(row.go_slug, 'mosh');
  assert.equal(row.ref_page, 'footer');
  assert.equal(row.http_status, 302);
});

test('a D1 failure never breaks the response', async () => {
  const { env, ctx } = setup();
  env.DB = { prepare() { return { bind() { return this; }, async run() { throw new Error('D1 down'); } }; } };
  const res = await worker.fetch(beacon(pageview), env, ctx);
  assert.equal(res.status, 204);
});

test('the daily cron deletes rows older than the retention window', async () => {
  const { env, ctx, DB } = setup();
  const now = Math.floor(Date.now() / 1000);
  const insert = DB.db.prepare("INSERT INTO cr2_web_events (ts, event_type, path, device_type) VALUES (?, 'pageview', '/', 'desktop')");
  insert.run(now - (RETENTION_DAYS + 1) * 86400);
  insert.run(now - 10);
  const pending = [];
  await worker.scheduled({}, env, { waitUntil(p) { pending.push(p); } });
  await Promise.all(pending);
  assert.equal(DB.db.prepare('SELECT count(*) AS n FROM cr2_web_events').get().n, 1);
});

test('wrangler.toml binds D1, points at analytics.chillwithr2.com and has no workers.dev or Analytics Engine', () => {
  const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
  assert.match(toml, /\[\[d1_databases\]\]\s*\nbinding = "DB"/);
  assert.match(toml, /migrations_dir = "migrations"/);
  assert.match(toml, /analytics\.chillwithr2\.com/);
  assert.match(toml, /workers_dev = false/);
  assert.match(toml, /ENVIRONMENT = "production"/);
  assert.doesNotMatch(toml, /analytics_engine_datasets|localhost/);
});

test('the site emits the beacon only when PUBLIC_ANALYTICS_ENDPOINT is set, and honours DNT and GPC', () => {
  const component = readFileSync(new URL('../../../src/components/Analytics.astro', import.meta.url), 'utf8');
  const live = readFileSync(new URL('../../../src/pages/live.astro', import.meta.url), 'utf8');
  const config = readFileSync(new URL('../../../src/site-config.ts', import.meta.url), 'utf8');
  const workflow = readFileSync(new URL('../../../.github/workflows/astro.yml', import.meta.url), 'utf8');
  assert.match(config, /PUBLIC_ANALYTICS_ENDPOINT/);
  assert.match(component, /\{endpoint && <script is:inline define:vars=\{\{ endpoint \}\}>/);
  assert.match(component, /navigator\.doNotTrack === '1'/);
  assert.match(component, /globalPrivacyControl/);
  assert.match(live, /\{analyticsEndpoint && <script is:inline/);
  assert.match(live, /navigator\.doNotTrack === '1'/);
  assert.match(workflow, /PUBLIC_ANALYTICS_ENDPOINT: \$\{\{ vars\.PUBLIC_ANALYTICS_ENDPOINT \}\}/);
});
