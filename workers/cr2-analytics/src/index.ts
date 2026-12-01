import { GO_DESTINATIONS, LIVE_STREAM_URL, hostOf, isLiveWindow } from './destinations';
import { buildPoint, deviceType, isBot, normalisePath, refererHost, shouldIgnorePath, type PointInput } from './event';

interface AnalyticsEngineDataset {
  writeDataPoint(point: { indexes: string[]; blobs: string[]; doubles: number[] }): void;
}

interface Env {
  CR2_WEB_EVENTS: AnalyticsEngineDataset;
  ORIGIN?: string;
  PARTNER_WEBHOOK_URL?: string;
}

const INTERESTS = ['Livestream segment', 'Live product testing', 'Clips and posts', 'A recurring segment', 'Not sure yet'];
const STARTS = ['This month', 'Next month', 'Exploring for later'];

async function readLimited(request: Request, max: number): Promise<string | null> {
  const declared = request.headers.get('content-length');
  if (declared && Number(declared) > max) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

function countryOf(request: Request): string {
  const cf = (request as Request & { cf?: { country?: string } }).cf;
  return cf?.country && /^[A-Z]{2}$/.test(cf.country) ? cf.country : 'XX';
}

function logPoint(env: Env, ctx: ExecutionContext, input: PointInput) {
  const point = buildPoint(input);
  if (!point || !env.CR2_WEB_EVENTS) return;
  ctx.waitUntil(Promise.resolve().then(() => {
    env.CR2_WEB_EVENTS.writeDataPoint(point);
  }).catch((error: unknown) => {
    console.log(JSON.stringify({ level: 'error', msg: 'analytics write failed', error: error instanceof Error ? error.name : 'error' }));
  }));
}

function allowOrigin(origin: string | null): Record<string, string> {
  if (!origin) return {};
  const ok = /^https:\/\/(chillwithr2\.com|[\w-]+\.github\.io)$/.test(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  if (!ok) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

function redirect(url: string): Response {
  return new Response(null, {
    status: 302,
    headers: {
      Location: url,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer-when-downgrade',
    },
  });
}

function meta(request: Request, path: string) {
  const ua = request.headers.get('user-agent') ?? '';
  return {
    country: countryOf(request),
    device_type: deviceType(ua, request.headers.get('sec-ch-ua-mobile')),
    referrer_host: refererHost(request.headers.get('referer')),
    path,
    bot: isBot(ua),
    prefetch: /prefetch/i.test(request.headers.get('purpose') ?? '') || /prefetch/i.test(request.headers.get('sec-purpose') ?? ''),
  };
}

async function handlePartner(request: Request, env: Env): Promise<Response> {
  const headers = allowOrigin(request.headers.get('origin'));
  const raw = await readLimited(request, 8000);
  if (raw == null) return new Response(JSON.stringify({ ok: false }), { status: 413, headers: { ...headers, 'Content-Type': 'application/json' } });
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw) as Record<string, unknown>; }
  catch { return new Response(JSON.stringify({ ok: false }), { status: 400, headers: { ...headers, 'Content-Type': 'application/json' } }); }
  const honey = String(body.honey ?? body._honey ?? '');
  if (honey) return Response.json({ ok: true }, { headers });
  const interest = String(body.interest ?? body['What are you interested in?'] ?? '');
  const start = String(body.start ?? body['When would you like to start?'] ?? '').trim();
  const name = String(body.name ?? '').trim();
  const email = String(body.email ?? '').trim();
  const project = String(body.project ?? '').trim();
  const message = String(body.message ?? '').trim();
  const website = String(body.website ?? body['Company website'] ?? '').trim();
  const xHandle = String(body.xHandle ?? body['X handle'] ?? '').trim();
  const valid = name && email && project && message && INTERESTS.includes(interest) && (start === '' || STARTS.includes(start)) && (!xHandle || /^@?[A-Za-z0-9_]{1,15}$/.test(xHandle)) && (!website || /^https?:\/\/\S+$/.test(website));
  if (!valid) return Response.json({ ok: false }, { status: 400, headers });
  if (!env.PARTNER_WEBHOOK_URL) return Response.json({ ok: false }, { status: 503, headers });
  const forward = await fetch(env.PARTNER_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      name, email, project, website, 'X handle': xHandle,
      'What are you interested in?': interest,
      'When would you like to start?': start,
      message,
      _subject: 'CR2: Partnership enquiry',
      _template: 'table',
    }),
  });
  if (!forward.ok) return Response.json({ ok: false }, { status: 502, headers });
  return Response.json({ ok: true }, { headers });
}

export default {
  async fetch(request: Request, env: Env, ctx: { waitUntil(promise: Promise<unknown>): void }): Promise<Response> {
    const url = new URL(request.url);
    const path = normalisePath(url.pathname);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: allowOrigin(request.headers.get('origin')) });
    if (request.method === 'HEAD') return new Response(null, { status: 204 });
    if (request.method === 'POST' && (path === '/collect/' || path === '/partner/')) {
      if (path === '/partner/') return handlePartner(request, env);
      const headers = allowOrigin(request.headers.get('origin'));
      const info = meta(request, path);
      if (info.bot || info.prefetch) return new Response(null, { status: 204, headers });
      const raw = await readLimited(request, 4096);
      if (raw == null) return new Response(null, { status: 413, headers });
      let payload: PointInput;
      try { payload = JSON.parse(raw) as PointInput; }
      catch { return new Response(null, { status: 400, headers }); }
      const slug = typeof payload.go_slug === 'string' ? payload.go_slug : '';
      const known = slug && GO_DESTINATIONS[slug] ? hostOf(GO_DESTINATIONS[slug]) : slug === 'live' ? hostOf(LIVE_STREAM_URL) : '';
      logPoint(env, ctx, {
        ...payload,
        path: typeof payload.path === 'string' ? payload.path : '/',
        go_target_host: known,
        country: info.country,
        device_type: info.device_type,
        referrer_host: payload.referrer_host || info.referrer_host,
      });
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== 'GET') return new Response(null, { status: 405 });
    const info = meta(request, path);
    const go = path.match(/^\/go\/([a-z0-9-]+)\/$/);
    if (go) {
      const dest = GO_DESTINATIONS[go[1]];
      if (!dest) return new Response('Unknown redirect', { status: 404, headers: { 'Cache-Control': 'no-store' } });
      if (!info.bot && !info.prefetch) {
        logPoint(env, ctx, {
          event_type: 'outbound_click',
          path,
          go_slug: go[1],
          go_target_host: hostOf(dest),
          ref_page: url.searchParams.get('ref') ?? '',
          utm_source: url.searchParams.get('utm_source') ?? '',
          utm_medium: url.searchParams.get('utm_medium') ?? '',
          utm_campaign: url.searchParams.get('utm_campaign') ?? '',
          utm_content: url.searchParams.get('utm_content') ?? '',
          referrer_host: info.referrer_host,
          country: info.country,
          device_type: info.device_type,
          http_status: 302,
        });
      }
      return redirect(dest);
    }
    if (path === '/live/' && isLiveWindow(new Date())) {
      if (!info.bot && !info.prefetch) {
        logPoint(env, ctx, {
          event_type: 'live_redirect',
          path,
          go_slug: 'live',
          go_target_host: hostOf(LIVE_STREAM_URL),
          referrer_host: info.referrer_host,
          country: info.country,
          device_type: info.device_type,
          http_status: 302,
          utm_source: url.searchParams.get('utm_source') ?? '',
          utm_medium: url.searchParams.get('utm_medium') ?? '',
          utm_campaign: url.searchParams.get('utm_campaign') ?? '',
          utm_content: url.searchParams.get('utm_content') ?? '',
        });
      }
      return redirect(LIVE_STREAM_URL);
    }
    if (!env.ORIGIN || info.bot || info.prefetch || shouldIgnorePath(path)) {
      if (!env.ORIGIN) return new Response('cr2 analytics', { status: path === '/' ? 200 : 404, headers: { 'Cache-Control': 'no-store' } });
    }
    if (env.ORIGIN) {
      const originUrl = new URL(url.pathname + url.search, env.ORIGIN);
      const response = await fetch(originUrl, { headers: request.headers, redirect: 'manual' });
      if (!info.bot && !info.prefetch && !shouldIgnorePath(path)) {
        logPoint(env, ctx, {
          event_type: 'pageview',
          path,
          referrer_host: info.referrer_host,
          country: info.country,
          device_type: info.device_type,
          http_status: response.status,
          utm_source: url.searchParams.get('utm_source') ?? '',
          utm_medium: url.searchParams.get('utm_medium') ?? '',
          utm_campaign: url.searchParams.get('utm_campaign') ?? '',
          utm_content: url.searchParams.get('utm_content') ?? '',
        });
      }
      return response;
    }
    return new Response('cr2 analytics', { status: 200, headers: { 'Cache-Control': 'no-store' } });
  },
};
