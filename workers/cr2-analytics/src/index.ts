import {
  GO_DESTINATIONS,
  LIVE_STREAM_URL,
  cleanRef,
  deviceType,
  eventFromBeacon,
  hostOnly,
  isBot,
  isLiveWindow,
  isPrefetch,
  isStaticAsset,
  normalizePath,
  toDataPoint,
  utmOrNone,
  type Cr2Event
} from './schema';

interface AnalyticsEngine {
  writeDataPoint(event: { indexes: string[]; blobs: string[]; doubles: number[] }): void;
}

export interface Env {
  CR2_WEB_EVENTS: AnalyticsEngine;
  ORIGIN?: string;
  ALLOWED_ORIGINS?: string;
}

function cors(response: Response, request: Request, env: Env): Response {
  const origin = request.headers.get('origin') || '';
  const allowed = (env.ALLOWED_ORIGINS || 'https://chillwithr2.com,http://localhost:4321,http://127.0.0.1:4321')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const headers = new Headers(response.headers);
  if (allowed.includes(origin) || allowed.includes('*')) headers.set('access-control-allow-origin', origin || '*');
  headers.set('access-control-allow-methods', 'POST, OPTIONS');
  headers.set('access-control-allow-headers', 'content-type');
  headers.set('access-control-max-age', '86400');
  headers.set('vary', 'Origin');
  return new Response(response.body, { status: response.status, headers });
}

function write(env: Env, event: Cr2Event) {
  env.CR2_WEB_EVENTS.writeDataPoint(toDataPoint(event));
}

function shouldSkip(request: Request, path: string): boolean {
  if (request.method !== 'GET' && request.method !== 'POST') return true;
  if (isPrefetch(request.headers)) return true;
  if (isBot(request.headers.get('user-agent') || '')) return true;
  if (request.method === 'GET' && isStaticAsset(path)) return true;
  return false;
}

function fromGet(request: Request, path: string, status: number, extra: Partial<Cr2Event> = {}): Cr2Event {
  const url = new URL(request.url);
  const country = typeof request.cf?.country === 'string' && request.cf.country ? request.cf.country : 'XX';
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
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = normalizePath(url.pathname);

    if (request.method === 'OPTIONS') return cors(new Response(null, { status: 204 }), request, env);

    if (request.method === 'POST') {
      if (!shouldSkip(request, path)) {
        const raw = await request.text();
        if (raw.length <= 4096) {
          try {
            const event = eventFromBeacon(JSON.parse(raw), request);
            if (event) ctx.waitUntil(Promise.resolve(write(env, event)));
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
        ctx.waitUntil(Promise.resolve(write(env, fromGet(request, path, 302, {
          event_type: 'outbound_click',
          go_slug: go[1]
        }))));
      }
      return redirect(target);
    }

    if (path === '/live/' && isLiveWindow(new Date())) {
      if (!shouldSkip(request, path)) {
        ctx.waitUntil(Promise.resolve(write(env, fromGet(request, path, 302, {
          event_type: 'live_redirect',
          go_slug: 'live'
        }))));
      }
      return redirect(LIVE_STREAM_URL);
    }

    if (env.ORIGIN) {
      const upstream = new URL(url.pathname + url.search, env.ORIGIN);
      const response = await fetch(upstream.toString(), { method: 'GET', headers: request.headers, redirect: 'manual' });
      if (!shouldSkip(request, path)) {
        ctx.waitUntil(Promise.resolve(write(env, fromGet(request, path, response.status, {
          event_type: path === '/live/' ? 'live_redirect' : 'pageview',
          go_slug: path === '/live/' ? 'live' : ''
        }))));
      }
      return response;
    }

    return new Response('CR2 analytics collector.', { status: path === '/live/' ? 200 : 404 });
  }
};
