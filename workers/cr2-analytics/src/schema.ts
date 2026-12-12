// Pure event shaping for the D1 table cr2_web_events (migrations/0001_create_cr2_web_events.sql).
// No IP addresses, cookies, full query strings, or full User-Agent strings.
// Visitors who send DNT: 1 or Sec-GPC: 1 are not recorded at all.

export const BOT_RE = /bot|crawler|spider|slurp|facebookexternalhit|twitterbot|discordbot|telegrambot|whatsapp|curl|wget|python-requests|headless|lighthouse|pingdom|uptime/i;

export const GO_DESTINATIONS: Record<string, string> = {
  mosh: 'https://mosh.trade',
  greenfeed: 'https://greenfeedhq.com',
  youtube: 'https://www.youtube.com/@chillwithr2official',
  spotify: 'https://open.spotify.com/show/5JWjx7TDqlVgUEwuuccipa',
  x: 'https://x.com/chillwithr2'
};

export const LIVE_STREAM_URL = 'https://x.com/chillwithr2';

const SHOW_DAYS = new Set([2, 4]);

/** Inclusive 14:45 UTC, exclusive 17:00 UTC, Tuesday and Thursday. Keep in sync with src/lib/live-schedule.ts. */
export function isLiveWindow(now: Date): boolean {
  if (!SHOW_DAYS.has(now.getUTCDay())) return false;
  const mins = now.getUTCHours() * 60 + now.getUTCMinutes();
  return mins >= 14 * 60 + 45 && mins < 17 * 60;
}

export function isStaticAsset(path: string): boolean {
  return /^\/(?:_astro|assets|licenses)\//.test(path)
    || /^\/favicon/.test(path)
    || /^\/apple-touch-icon/.test(path)
    || path === '/robots.txt'
    || /^\/sitemap.*\.xml$/.test(path)
    || path === '/feed.xml'
    || path === '/llms.txt'
    || path === '/llms-full.txt'
    || /\.(?:css|js|mjs|map|png|jpe?g|gif|webp|svg|ico|woff2?|ttf|xml|webmanifest)$/i.test(path);
}

export function isPrefetch(headers: Headers): boolean {
  const purpose = `${headers.get('purpose') || ''} ${headers.get('sec-purpose') || ''} ${headers.get('x-purpose') || ''} ${headers.get('x-moz') || ''}`.toLowerCase();
  return purpose.includes('prefetch');
}

export function isBot(userAgent: string): boolean {
  return BOT_RE.test(userAgent);
}

export function deviceType(userAgent: string): 'desktop' | 'mobile' | 'tablet' {
  const ua = userAgent.toLowerCase();
  if (/ipad|tablet|playbook|silk|android(?!.*mobile)/.test(ua)) return 'tablet';
  if (/mobi|iphone|ipod|android|phone/.test(ua)) return 'mobile';
  return 'desktop';
}

export function normalizePath(pathname: string): string {
  let path = pathname.split('?')[0].split('#')[0].toLowerCase();
  if (!path.startsWith('/')) path = `/${path}`;
  path = path.replace(/\/{2,}/g, '/');
  if (path.length > 1 && !path.endsWith('/')) path = `${path}/`;
  return path.slice(0, 256);
}

export function utmOrNone(value: string | null | undefined): string {
  const clean = String(value || '').trim().toLowerCase().replace(/@/g, '').replace(/[^a-z0-9_]/g, '').slice(0, 64);
  return clean || 'none';
}

export function hostOnly(value: string | null | undefined): string {
  if (!value) return 'direct';
  try {
    const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
    const host = new URL(withScheme).hostname.toLowerCase().replace(/^www\./, '');
    return host && host !== 'null' ? host.slice(0, 253) : 'direct';
  } catch {
    return 'direct';
  }
}

export function cleanRef(value: string | null | undefined): string {
  return String(value || '').trim().toLowerCase().replace(/[^a-z0-9_./-]/g, '').slice(0, 120);
}

export interface Cr2Event {
  event_type: 'pageview' | 'outbound_click' | 'live_redirect';
  path: string;
  go_slug: string;
  ref_page: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string;
  referer_host: string;
  country: string;
  device_type: 'desktop' | 'mobile' | 'tablet';
  http_status: number;
}

export const INSERT_SQL = 'INSERT INTO cr2_web_events (ts, event_type, path, go_slug, ref_page, utm_source, utm_medium, utm_campaign, utm_content, referer_host, country, device_type, http_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';

/** Rows older than this are deleted by the daily cron. */
export const RETENTION_DAYS = 400;
export const RETENTION_SQL = 'DELETE FROM cr2_web_events WHERE ts < ?';

/** Bind values for INSERT_SQL, in column order. ts is Unix seconds. */
export function toRow(event: Cr2Event, now: Date): Array<string | number> {
  return [
    Math.floor(now.getTime() / 1000),
    event.event_type,
    event.path,
    event.go_slug || '',
    event.ref_page || '',
    event.utm_source || 'none',
    event.utm_medium || 'none',
    event.utm_campaign || 'none',
    event.utm_content || 'none',
    event.referer_host || 'direct',
    (event.country || 'XX').slice(0, 8),
    event.device_type,
    event.http_status
  ];
}

/** True when the visitor asked not to be tracked (Do Not Track or Global Privacy Control). */
export function privacyOptOut(headers: Headers): boolean {
  return headers.get('dnt') === '1' || headers.get('sec-gpc') === '1';
}

const EVENT_TYPES = new Set(['pageview', 'outbound_click', 'live_redirect']);

export function eventFromBeacon(body: unknown, request: Request): Cr2Event | null {
  if (!body || typeof body !== 'object') return null;
  const record = body as Record<string, unknown>;
  const eventType = String(record.event_type || '');
  if (!EVENT_TYPES.has(eventType)) return null;
  const country = typeof request.cf?.country === 'string' && request.cf.country ? request.cf.country : 'XX';
  const status = eventType === 'pageview' ? 200 : 302;
  return {
    event_type: eventType as Cr2Event['event_type'],
    path: normalizePath(String(record.path || '/')),
    go_slug: cleanRef(typeof record.go_slug === 'string' ? record.go_slug : ''),
    ref_page: cleanRef(typeof record.ref_page === 'string' ? record.ref_page : ''),
    utm_source: utmOrNone(typeof record.utm_source === 'string' ? record.utm_source : ''),
    utm_medium: utmOrNone(typeof record.utm_medium === 'string' ? record.utm_medium : ''),
    utm_campaign: utmOrNone(typeof record.utm_campaign === 'string' ? record.utm_campaign : ''),
    utm_content: utmOrNone(typeof record.utm_content === 'string' ? record.utm_content : ''),
    referer_host: hostOnly(typeof record.referer_host === 'string' ? record.referer_host : request.headers.get('referer')),
    country,
    device_type: deviceType(request.headers.get('user-agent') || ''),
    http_status: status
  };
}
