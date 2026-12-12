import {
  GO_DESTINATIONS,
  INSERT_SQL,
  LIVE_STREAM_URL,
  RETENTION_DAYS,
  RETENTION_SQL,
  cleanRef,
  deviceType,
  eventFromBeacon,
  hostOnly,
  isBot,
  isLiveWindow,
  isPrefetch,
  isStaticAsset,
  normalizePath,
  privacyOptOut,
  toRow,
  utmOrNone,
  type Cr2Event
} from './schema.ts';

interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  run(): Promise<unknown>;
}

interface D1Like {
  prepare(sql: string): D1Statement;
}

interface WaitUntil {
  waitUntil(promise: Promise<unknown>): void;
}

export interface Env {
  DB: D1Like;
  ORIGIN?: string;
  ALLOWED_ORIGINS?: string;
  ENVIRONMENT?: string;
}

const PRODUCTION_ORIGINS = ['https://chillwithr2.com', 'https://www.chillwithr2.com'];
const DEV_ORIGINS = ['http://localhost:4321', 'http://127.0.0.1:4321'];

/** Site origins allowed to send beacons. Localhost only when ENVIRONMENT is not "production". */
export function allowedOrigins(env: Env): string[] {
  const configured = String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter((item) => /^https:\/\/[^\s/]+$/.test(item) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(item));
  const base = configured.length ? configured : PRODUCTION_ORIGINS;
  const isLocal = (origin: string) => /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const list = env.ENVIRONMENT === 'production' ? base.filter((origin) => !isLocal(origin)) : [...base, ...DEV_ORIGINS];
  return [...new Set(list)];
}

function cors(response: Response, request: Request, env: Env): Response {
  const origin = request.headers.get('origin') || '';
  const headers = new Headers(response.headers);
  if (allowedOrigins(env).includes(origin)) headers.set('access-control-allow-origin', origin);
  headers.set('access-control-allow-methods', 'POST, OPTIONS');
  headers.set('access-control-allow-headers', 'content-type');
  headers.set('access-control-max-age', '86400');
  headers.set('vary', 'Origin');
  return new Response(response.body, { status: response.status, headers });
}

export async function write(env: Env, event: Cr2Event, now = new Date()): Promise<void> {
  try {
    await env.DB.prepare(INSERT_SQL).bind(...toRow(event, now)).run();
  } catch {
    // Analytics must never break a page view or a redirect.
  }
}

function shouldSkip(request: Request, path: string): boolean {
  if (request.method !== 'GET' && request.method !== 'POST') return true;
  if (privacyOptOut(request.headers)) return true;
  if (isPrefetch(request.headers)) return true;
  if (isBot(request.headers.get('user-agent') || '')) return true;
  if (request.method === 'GET' && isStaticAsset(path)) return true;
  return false;
}

function fromGet(request: Request, path: string, status: number, extra: Partial<Cr2Event> = {}): Cr2Event {
  const url = new URL(request.url);
  const cf = (request as unknown as { cf?: { country?: unknown } }).cf;
  const country = typeof cf?.country === 'string' && cf.country ? cf.country : 'XX';
  return {
    event_type: extra.event_type || 'pageview',
    path,
    go_slug: extra.go_slug || '',
    ref_page: extra.ref_page || cleanRef(url.searchParams.get('ref')),
    utm_source: utmOrNone(url.searchParams.get('utm_source')),
    utm_medium: utmOrNone(url.searchParams.get('utm_medium')),
    utm_campaign: utmOrNone(url.searchParams.get('utm_campaign')),
    utm_content: utmOrNone(url.searchParams.get('utm_content')),
    referer_host: hostOnly(request.headers.get('referer')),
    country,
    device_type: deviceType(request.headers.get('user-agent') || ''),
    http_status: status
  };
}

function redirect(target: string): Response {
  return new Response(null, {
    status: 302,
    headers: {
      location: target,
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer-when-downgrade'
    }
  });
}

export default {
  async fetch(request: Request, env: Env, ctx: WaitUntil): Promise<Response> {
    const url = new URL(request.url);
    const path = normalizePath(url.pathname);

    if (request.method === 'OPTIONS') return cors(new Response(null, { status: 204 }), request, env);

    if (request.method === 'POST') {
      // Beacons are accepted only from the site itself. Anything else is answered but never stored.
      const fromSite = allowedOrigins(env).includes(request.headers.get('origin') || '');
      if (fromSite && !shouldSkip(request, path)) {
        const raw = await request.text();
        if (raw.length <= 4096) {
          try {
            const event = eventFromBeacon(JSON.parse(raw), request);
            if (event) ctx.waitUntil(write(env, event));
          } catch {
            // Ignore malformed beacons. Do not store the body.
          }
        }
      }
      return cors(new Response(null, { status: 204 }), request, env);
    }

    if (request.method !== 'GET') return new Response(null, { status: 405 });

    const go = path.match(/^\/go\/([a-z0-9-]+)\/$/);
    if (go && GO_DESTINATIONS[go[1]]) {
      const target = GO_DESTINATIONS[go[1]];
      if (!shouldSkip(request, path)) {
        ctx.waitUntil(write(env, fromGet(request, path, 302, { event_type: 'outbound_click', go_slug: go[1] })));
      }
      return redirect(target);
    }

    if (path === '/live/' && isLiveWindow(new Date())) {
      if (!shouldSkip(request, path)) {
        ctx.waitUntil(write(env, fromGet(request, path, 302, { event_type: 'live_redirect', go_slug: 'live' })));
      }
      return redirect(LIVE_STREAM_URL);
    }

    if (env.ORIGIN) {
      const upstream = new URL(url.pathname + url.search, env.ORIGIN);
      const response = await fetch(upstream.toString(), { method: 'GET', headers: request.headers, redirect: 'manual' });
      if (!shouldSkip(request, path)) {
        ctx.waitUntil(write(env, fromGet(request, path, response.status, {
          event_type: path === '/live/' ? 'live_redirect' : 'pageview',
          go_slug: path === '/live/' ? 'live' : ''
        })));
      }
      return response;
    }

    return new Response('CR2 analytics collector.', { status: path === '/live/' ? 200 : 404 });
  },

  /** Daily retention: delete rows older than RETENTION_DAYS. */
  async scheduled(_controller: unknown, env: Env, ctx: WaitUntil): Promise<void> {
    const cutoff = Math.floor(Date.now() / 1000) - RETENTION_DAYS * 86400;
    ctx.waitUntil(env.DB.prepare(RETENTION_SQL).bind(cutoff).run());
  }
};
