// CR2 contact forms Worker: guest requests and partnership enquiries.
//
// Hard rules:
// - The delivery inbox comes only from env.FORMS_TO (a Cloudflare secret). It never appears in git.
// - Fail closed: missing config, a foreign Origin, a missing or failed Turnstile check,
//   or too many requests from one client all stop the request before anything is stored or sent.
// - Stored submissions expire after 90 days. No IP address is stored, only a salted hash is used
//   as the rate limit key and it is never written to the record.
//
// This file has no Cloudflare runtime imports so it can be unit tested in Node.
// src/index.ts wires in the real EmailMessage class from cloudflare:email.

export interface KVLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface RateLimiterLike {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  CR2_FORMS: KVLike;
  SEND_EMAIL?: unknown;
  FORMS_RATE_LIMITER?: RateLimiterLike;
  FORMS_TO?: string;
  FORMS_FROM?: string;
  TURNSTILE_SECRET_KEY?: string;
  ENVIRONMENT?: string;
  ALLOWED_ORIGINS?: string;
}

export interface Deps {
  /** Sends one raw MIME message. Throws on failure. */
  sendEmail(env: Env, from: string, to: string, raw: string): Promise<void>;
  /** Defaults to global fetch. Injected in tests. */
  fetch?: typeof fetch;
  now?: () => Date;
}

export const RECORD_TTL_SECONDS = 60 * 60 * 24 * 90; // 7776000, 90 days
export const RATE_LIMIT = 5;
export const RATE_WINDOW_SECONDS = 60;
export const MAX_BODY_BYTES = 16 * 1024;
export const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export const PRODUCTION_ORIGINS = ['https://chillwithr2.com', 'https://www.chillwithr2.com'];
export const DEV_ORIGINS = ['http://localhost:4321', 'http://127.0.0.1:4321'];

export function isProduction(env: Env): boolean {
  return env.ENVIRONMENT === 'production';
}

/** Production origins only, plus localhost when ENVIRONMENT is not "production". */
export function allowedOrigins(env: Env): string[] {
  const configured = String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter((item) => /^https?:\/\/[^\s/]+$/.test(item));
  const base = configured.length ? configured : PRODUCTION_ORIGINS;
  const list = isProduction(env)
    ? base.filter((origin) => !isLocalOrigin(origin))
    : [...base, ...DEV_ORIGINS];
  return [...new Set(list)];
}

function isLocalOrigin(origin: string): boolean {
  try {
    const host = new URL(origin).hostname;
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.localhost');
  } catch {
    return true;
  }
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') || '';
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (allowedOrigins(env).includes(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

function json(request: Request, env: Env, body: Record<string, unknown>, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...corsHeaders(request, env),
      ...extra,
    },
  });
}

function fail(request: Request, env: Env, status: number, error: string, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}): Response {
  return json(request, env, { ok: false, success: false, error, ...extra }, status, headers);
}

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());
const oneLine = (s: string): string => s.replace(/[\r\n]+/g, ' ');
export const looksEmail = (s: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const looksTelegram = (s: string): boolean =>
  /^@?[A-Za-z0-9_]{3,64}$/.test(s) || /^(https?:\/\/)?(t\.me|telegram\.me)\/[A-Za-z0-9_]{3,64}\/?$/i.test(s);

function b64utf8(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function encodeHeader(s: string): string {
  return /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64utf8(s)}?=`;
}

export interface SubmissionRecord {
  key: string;
  kind: 'guest' | 'sponsor';
  name: string;
  project: string;
  email: string;
  message: string;
  xHandle: string;
  showDay: string;
  website: string;
  receivedAt: string;
  origin: string;
  country: string;
  emailed: boolean;
  emailError: string | null;
}

export function buildMime(rec: SubmissionRecord, from: string, to: string, replyTo: string | null, now: Date): string {
  const lines = [
    `Kind: ${rec.kind}`,
    `Name: ${rec.name}`,
    `Project: ${rec.project}`,
    `Contact: ${rec.email}`,
    rec.xHandle ? `X handle: ${rec.xHandle}` : null,
    rec.website ? `Website: ${rec.website}` : null,
    rec.showDay ? `Show day: ${rec.showDay}` : null,
    `Submitted: ${rec.receivedAt}`,
    `Record key: ${rec.key}`,
    '',
    rec.message,
    '',
  ].filter((l): l is string => l !== null);
  const subject = encodeHeader(oneLine(`[CR2 ${rec.kind}] ${rec.name}, ${rec.project}`).slice(0, 200));
  const headers = [
    `From: Chill with R2 Forms <${from}>`,
    `To: ${to}`,
    `Subject: ${subject}`,
    `Date: ${now.toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@chillwithr2.com>`,
    replyTo ? `Reply-To: ${oneLine(replyTo)}` : null,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
  ].filter(Boolean);
  const body = b64utf8(lines.join('\r\n')).replace(/(.{76})/g, '$1\r\n');
  return `${headers.join('\r\n')}\r\n\r\n${body}\r\n`;
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const declared = Number(request.headers.get('Content-Length') || '0');
  if (declared > MAX_BODY_BYTES) throw new RangeError('too large');
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) throw new RangeError('too large');
  const ct = request.headers.get('Content-Type') || '';
  if (ct.includes('application/x-www-form-urlencoded')) {
    return Object.fromEntries(new URLSearchParams(raw));
  }
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new SyntaxError('bad json');
  return data as Record<string, unknown>;
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Salted hash of the client IP. Used only as a rate limit key, never stored with a submission. */
export async function clientKey(request: Request, env: Env): Promise<string> {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  return (await sha256Hex(`cr2-forms:${env.TURNSTILE_SECRET_KEY || ''}:${ip}`)).slice(0, 32);
}

/** Returns true when the request is within the limit. Uses the Rate Limiting binding, else a KV counter. */
export async function withinRateLimit(env: Env, key: string, now: Date): Promise<boolean> {
  if (env.FORMS_RATE_LIMITER) {
    const { success } = await env.FORMS_RATE_LIMITER.limit({ key });
    return success;
  }
  const window = Math.floor(now.getTime() / 1000 / RATE_WINDOW_SECONDS);
  const kvKey = `rl:${key}:${window}`;
  const count = Number((await env.CR2_FORMS.get(kvKey)) || '0');
  if (count >= RATE_LIMIT) return false;
  // KV TTL minimum is 60 seconds. Two windows keeps the counter alive for the whole window.
  await env.CR2_FORMS.put(kvKey, String(count + 1), { expirationTtl: RATE_WINDOW_SECONDS * 2 });
  return true;
}

export async function verifyTurnstile(token: string, request: Request, env: Env, deps: Deps): Promise<{ ok: boolean; reason?: string }> {
  const doFetch = deps.fetch || fetch;
  const form = new FormData();
  form.append('secret', env.TURNSTILE_SECRET_KEY || '');
  form.append('response', token);
  const ip = request.headers.get('CF-Connecting-IP');
  if (ip) form.append('remoteip', ip);
  form.append('idempotency_key', crypto.randomUUID());
  let result: { success?: boolean; hostname?: string; 'error-codes'?: string[] };
  try {
    const response = await doFetch(TURNSTILE_VERIFY_URL, { method: 'POST', body: form });
    if (!response.ok) return { ok: false, reason: `siteverify ${response.status}` };
    result = await response.json();
  } catch {
    return { ok: false, reason: 'siteverify unreachable' };
  }
  if (result.success !== true) return { ok: false, reason: (result['error-codes'] || []).join(',') || 'rejected' };
  if (isProduction(env)) {
    const hosts = allowedOrigins(env).map((origin) => new URL(origin).hostname);
    if (!result.hostname || !hosts.includes(result.hostname)) return { ok: false, reason: 'hostname' };
  }
  return { ok: true };
}

async function handleContact(request: Request, env: Env, deps: Deps): Promise<Response> {
  const now = (deps.now || (() => new Date()))();
  const origin = request.headers.get('Origin') || '';

  // 1. Strict Origin allow-list. Browsers always send Origin on a cross-origin POST.
  if (!allowedOrigins(env).includes(origin)) return fail(request, env, 403, 'Forbidden origin.');

  // 2. Configuration must be complete before we accept anything.
  if (!env.FORMS_TO || !looksEmail(env.FORMS_TO) || !env.TURNSTILE_SECRET_KEY || !env.CR2_FORMS || !env.SEND_EMAIL) {
    return fail(request, env, 503, 'This form is temporarily unavailable. Please try again later.');
  }

  // 3. Per client rate limit, before parsing the body or calling Turnstile.
  if (!(await withinRateLimit(env, await clientKey(request, env), now))) {
    return fail(request, env, 429, 'Too many attempts. Please wait a minute and try again.', {}, { 'Retry-After': String(RATE_WINDOW_SECONDS) });
  }

  let data: Record<string, unknown>;
  try {
    data = await readBody(request);
  } catch (error) {
    if (error instanceof RangeError) return fail(request, env, 413, 'Request is too large.');
    return fail(request, env, 400, 'Invalid request body.');
  }

  // 4. Honeypot. Real visitors never see this field.
  if (str(data._honey)) return fail(request, env, 400, 'Rejected.');

  // 5. Turnstile, server side.
  const token = str(data['cf-turnstile-response'] ?? data.turnstileToken);
  if (!token || token.length > 2048) return fail(request, env, 400, 'Please complete the security check and try again.');
  const verdict = await verifyTurnstile(token, request, env, deps);
  if (!verdict.ok) return fail(request, env, 403, 'The security check failed. Please refresh the page and try again.');

  // 6. Field validation.
  const kind = str(data.kind) || 'guest';
  if (kind !== 'guest' && kind !== 'sponsor') return fail(request, env, 400, 'Invalid kind.');
  const name = str(data.name), project = str(data.project), email = str(data.email), message = str(data.message);
  const xHandle = str(data.xHandle), showDay = str(data.showDay), website = str(data.website);
  const errors: Record<string, string> = {};
  if (!name || name.length > 100) errors.name = 'Name is required (max 100 characters).';
  if (!project || project.length > 160) errors.project = 'Project is required (max 160 characters).';
  if (!message || message.length > 3000) errors.message = 'Message is required (max 3000 characters).';
  if (kind === 'sponsor') {
    if (!looksEmail(email) || email.length > 254) errors.email = 'A valid email is required.';
  } else if (!(looksEmail(email) || looksTelegram(email)) || email.length > 254) {
    errors.email = 'Enter a valid email or Telegram handle.';
  }
  if (xHandle.length > 200) errors.xHandle = 'X handle is too long.';
  if (showDay.length > 100) errors.showDay = 'Show day is too long.';
  if (website.length > 300) errors.website = 'Website is too long.';
  if (Object.keys(errors).length) return fail(request, env, 400, 'Please check the form fields.', { errors });

  // 7. Store with a 90 day TTL, then email.
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  const key = `sub:${now.getTime()}:${kind}:${rand}`;
  const cf = (request as unknown as { cf?: { country?: unknown } }).cf;
  const record: SubmissionRecord = {
    key, kind, name, project, email, message, xHandle, showDay, website,
    receivedAt: now.toISOString(),
    origin,
    country: typeof cf?.country === 'string' ? cf.country : '',
    emailed: false,
    emailError: null,
  };
  try {
    await env.CR2_FORMS.put(key, JSON.stringify(record), { expirationTtl: RECORD_TTL_SECONDS });
  } catch {
    return json(request, env, { ok: false, success: false, stored: false, error: 'Could not save your submission. Please try again.' }, 500);
  }

  const from = env.FORMS_FROM && looksEmail(env.FORMS_FROM) ? env.FORMS_FROM : 'forms@chillwithr2.com';
  try {
    await deps.sendEmail(env, from, env.FORMS_TO, buildMime(record, from, env.FORMS_TO, looksEmail(email) ? email : null, now));
    record.emailed = true;
  } catch (error) {
    record.emailError = String(error instanceof Error ? error.message : error).slice(0, 500);
  }
  try {
    await env.CR2_FORMS.put(key, JSON.stringify(record), { expirationTtl: RECORD_TTL_SECONDS });
  } catch { /* the first write already holds the submission */ }

  return json(request, env, { ok: true, success: true, stored: true, emailed: record.emailed });
}

export async function handle(request: Request, env: Env, deps: Deps): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  if (path === '/health' && request.method === 'GET') return json(request, env, { ok: true, service: 'cr2-forms' });
  if (path === '/contact') {
    if (request.method === 'OPTIONS') {
      const allowed = allowedOrigins(env).includes(request.headers.get('Origin') || '');
      return new Response(null, { status: allowed ? 204 : 403, headers: corsHeaders(request, env) });
    }
    if (request.method === 'POST') return handleContact(request, env, deps);
    return fail(request, env, 405, 'Method not allowed.', {}, { Allow: 'POST, OPTIONS' });
  }
  return fail(request, env, 404, 'Not found.');
}
