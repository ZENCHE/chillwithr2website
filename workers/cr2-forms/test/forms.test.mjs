import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  handle,
  allowedOrigins,
  RECORD_TTL_SECONDS,
  TURNSTILE_VERIFY_URL,
} from '../src/handler.ts';

const ORIGIN = 'https://chillwithr2.com';
const INBOX = 'you@example.com';
const URL_CONTACT = 'https://api.chillwithr2.com/contact';

function memoryKV() {
  const store = new Map();
  const puts = [];
  return {
    store,
    puts,
    async get(key) { return store.has(key) ? store.get(key) : null; },
    async put(key, value, options) { puts.push({ key, value, options }); store.set(key, value); },
  };
}

function makeEnv(overrides = {}) {
  return {
    CR2_FORMS: memoryKV(),
    SEND_EMAIL: {},
    FORMS_TO: INBOX,
    FORMS_FROM: 'forms@example.com',
    TURNSTILE_SECRET_KEY: 'test-secret',
    ENVIRONMENT: 'production',
    ALLOWED_ORIGINS: 'https://chillwithr2.com,https://www.chillwithr2.com',
    ...overrides,
  };
}

function makeDeps({ turnstile = { success: true, hostname: 'chillwithr2.com' }, sendFails = false } = {}) {
  const sent = [];
  const verifyCalls = [];
  return {
    sent,
    verifyCalls,
    async sendEmail(env, from, to, raw) {
      if (sendFails) throw new Error('send failed');
      sent.push({ from, to, raw });
    },
    async fetch(url, init) {
      verifyCalls.push({ url, body: init.body });
      return new Response(JSON.stringify(turnstile), { status: 200, headers: { 'Content-Type': 'application/json' } });
    },
    now: () => new Date('2026-12-12T12:00:00Z'),
  };
}

const goodBody = {
  kind: 'guest',
  name: 'Test Guest',
  project: 'Test Project',
  email: 'guest@example.com',
  xHandle: '@testguest',
  message: 'A test pitch.',
  _honey: '',
  'cf-turnstile-response': 'token-123',
};

function post(body = goodBody, { origin = ORIGIN, ip = '203.0.113.7', headers = {} } = {}) {
  const h = { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, ...headers };
  if (origin !== null) h.Origin = origin;
  return new Request(URL_CONTACT, { method: 'POST', headers: h, body: typeof body === 'string' ? body : JSON.stringify(body) });
}

async function body(res) { return JSON.parse(await res.text()); }

test('a valid submission is stored with a 90 day TTL and emailed to env.FORMS_TO only', async () => {
  const env = makeEnv();
  const deps = makeDeps();
  const res = await handle(post(), env, deps);
  assert.equal(res.status, 200);
  assert.deepEqual(await body(res), { ok: true, success: true, stored: true, emailed: true });
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.equal(RECORD_TTL_SECONDS, 7776000);
  const subs = env.CR2_FORMS.puts.filter((p) => p.key.startsWith('sub:'));
  assert.ok(subs.length >= 1);
  for (const p of subs) assert.equal(p.options.expirationTtl, 7776000);
  const record = JSON.parse(subs.at(-1).value);
  assert.equal(record.emailed, true);
  assert.equal(JSON.stringify(record).includes('203.0.113.7'), false, 'no raw IP in the stored record');
  assert.equal(deps.sent.length, 1);
  assert.equal(deps.sent[0].to, INBOX);
  assert.match(deps.sent[0].raw, new RegExp(`^To: ${INBOX}$`, 'm'));
  assert.equal(deps.verifyCalls[0].url, TURNSTILE_VERIFY_URL);
  assert.equal(deps.verifyCalls[0].body.get('secret'), 'test-secret');
  assert.equal(deps.verifyCalls[0].body.get('response'), 'token-123');
});

test('foreign, missing and localhost origins are rejected in production with 403', async () => {
  for (const origin of ['https://evil.example', null, 'http://localhost:4321', 'http://127.0.0.1:4321', 'https://chillwithr2.com.evil.example']) {
    const env = makeEnv();
    const deps = makeDeps();
    const res = await handle(post(goodBody, { origin }), env, deps);
    assert.equal(res.status, 403, String(origin));
    assert.equal(deps.sent.length, 0);
    assert.equal(env.CR2_FORMS.puts.length, 0);
  }
});

test('localhost is dropped from the allow-list in production even if configured', () => {
  const prod = allowedOrigins(makeEnv({ ALLOWED_ORIGINS: 'https://chillwithr2.com,http://localhost:4321' }));
  assert.deepEqual(prod, ['https://chillwithr2.com']);
  const dev = allowedOrigins(makeEnv({ ENVIRONMENT: 'development' }));
  assert.ok(dev.includes('http://localhost:4321'));
  assert.ok(dev.includes('https://chillwithr2.com'));
});

test('localhost is accepted when ENVIRONMENT is not production', async () => {
  const env = makeEnv({ ENVIRONMENT: 'development' });
  const res = await handle(post(goodBody, { origin: 'http://localhost:4321' }), env, makeDeps({ turnstile: { success: true, hostname: 'example.com' } }));
  assert.equal(res.status, 200);
});

test('preflight only succeeds for allowed origins', async () => {
  const env = makeEnv();
  const ok = await handle(new Request(URL_CONTACT, { method: 'OPTIONS', headers: { Origin: ORIGIN } }), env, makeDeps());
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  const bad = await handle(new Request(URL_CONTACT, { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } }), env, makeDeps());
  assert.equal(bad.status, 403);
  assert.equal(bad.headers.get('Access-Control-Allow-Origin'), null);
});

test('missing Turnstile token returns 400, a failed or wrong host verdict returns 403', async () => {
  const noToken = { ...goodBody };
  delete noToken['cf-turnstile-response'];
  let env = makeEnv();
  let deps = makeDeps();
  let res = await handle(post(noToken), env, deps);
  assert.equal(res.status, 400);
  assert.equal(deps.verifyCalls.length, 0);
  assert.equal(deps.sent.length, 0);

  for (const turnstile of [{ success: false, 'error-codes': ['invalid-input-response'] }, { success: true, hostname: 'evil.example' }]) {
    env = makeEnv();
    deps = makeDeps({ turnstile });
    res = await handle(post(), env, deps);
    assert.equal(res.status, 403);
    assert.equal(deps.sent.length, 0);
    assert.equal(env.CR2_FORMS.puts.filter((p) => p.key.startsWith('sub:')).length, 0);
  }
});

test('Turnstile network failure fails closed', async () => {
  const env = makeEnv();
  const deps = makeDeps();
  deps.fetch = async () => { throw new Error('offline'); };
  const res = await handle(post(), env, deps);
  assert.equal(res.status, 403);
  assert.equal(deps.sent.length, 0);
});

test('missing FORMS_TO or TURNSTILE_SECRET_KEY fails closed before storing', async () => {
  for (const missing of ['FORMS_TO', 'TURNSTILE_SECRET_KEY']) {
    const env = makeEnv({ [missing]: '' });
    const deps = makeDeps();
    const res = await handle(post(), env, deps);
    assert.equal(res.status, 503, missing);
    assert.equal(env.CR2_FORMS.puts.length, 0);
    assert.equal(deps.sent.length, 0);
  }
});

test('KV fallback rate limit: the 6th POST in a minute from one IP returns 429', async () => {
  const env = makeEnv();
  const deps = makeDeps();
  for (let i = 0; i < 5; i++) assert.equal((await handle(post(), env, deps)).status, 200, `request ${i + 1}`);
  const blocked = await handle(post(), env, deps);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get('Retry-After'), '60');
  assert.equal((await handle(post(goodBody, { ip: '198.51.100.9' }), env, deps)).status, 200, 'another IP is unaffected');
  for (const p of env.CR2_FORMS.puts.filter((p) => p.key.startsWith('rl:'))) {
    assert.equal(p.key.includes('203.0.113.7'), false, 'rate limit keys hold a hash, not the IP');
  }
});

test('the Rate Limiting binding is used when present', async () => {
  const keys = [];
  const env = makeEnv({ FORMS_RATE_LIMITER: { async limit({ key }) { keys.push(key); return { success: false }; } } });
  const deps = makeDeps();
  const res = await handle(post(), env, deps);
  assert.equal(res.status, 429);
  assert.equal(keys.length, 1);
  assert.match(keys[0], /^[0-9a-f]{32}$/);
  assert.equal(deps.verifyCalls.length, 0, 'Turnstile is not called once rate limited');
});

test('honeypot, bad JSON, oversize bodies and invalid fields are 4xx', async () => {
  const cases = [
    [post({ ...goodBody, _honey: 'spam' }), 400],
    [post('{not json'), 400],
    [post('[]'), 400],
    [post({ ...goodBody, message: 'x'.repeat(20000) }), 413],
    [post({ ...goodBody, kind: 'other' }), 400],
    [post({ ...goodBody, email: 'not an email' }), 400],
    [post({ ...goodBody, kind: 'sponsor', email: '@telegramonly' }), 400],
    [post({ ...goodBody, name: '' }), 400],
  ];
  for (const [req, status] of cases) {
    const env = makeEnv();
    const deps = makeDeps();
    const res = await handle(req, env, deps);
    assert.equal(res.status, status);
    assert.equal(deps.sent.length, 0);
  }
});

test('email failure keeps the stored record and reports emailed false', async () => {
  const env = makeEnv();
  const res = await handle(post(), env, makeDeps({ sendFails: true }));
  assert.equal(res.status, 200);
  assert.equal((await body(res)).emailed, false);
});

test('GET on /contact is 405, unknown paths are 404, health is 200', async () => {
  const env = makeEnv();
  assert.equal((await handle(new Request(URL_CONTACT), env, makeDeps())).status, 405);
  assert.equal((await handle(new Request('https://api.chillwithr2.com/nope'), env, makeDeps())).status, 404);
  assert.equal((await handle(new Request('https://api.chillwithr2.com/health'), env, makeDeps())).status, 200);
});

test('no inbox address is committed in the forms Worker', () => {
  for (const file of ['../src/handler.ts', '../src/index.ts', '../wrangler.toml', '../README.md']) {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8');
    const emails = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [];
    for (const email of emails) {
      assert.ok(email.endsWith('@example.com') || email.endsWith('@chillwithr2.com'), `${file}: ${email}`);
    }
    assert.doesNotMatch(text, /FORMS_TO\s*=\s*"/, `${file} must not set FORMS_TO as a var`);
  }
});
