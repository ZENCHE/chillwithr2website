export const EVENT_TYPES = ['pageview', 'outbound_click', 'live_redirect'] as const;
export type EventType = (typeof EVENT_TYPES)[number];

const BOT = /bot|crawler|spider|slurp|facebookexternalhit|twitterbot|discordbot|telegrambot|whatsapp|curl|wget|python-requests|headless|lighthouse|pingdom|uptime/i;
const STATIC = /^\/(?:_astro\/|assets\/|favicon|apple-touch-icon|robots\.txt$|sitemap.*\.xml$|feed\.xml$|llms(?:-full)?\.txt$)/i;

export function isBot(ua: string): boolean {
  return BOT.test(ua);
}

export function shouldIgnorePath(path: string): boolean {
  return STATIC.test(path);
}

export function normalisePath(input: string): string {
  let path = input.split('?')[0].split('#')[0].toLowerCase();
  if (!path.startsWith('/')) path = `/${path}`;
  path = path.replace(/\/+/g, '/');
  if (path.length > 1 && !path.endsWith('/')) path += '/';
  return path.slice(0, 300);
}

export function cleanToken(value: unknown): string {
  return typeof value === 'string' && /^[a-z0-9_]{1,64}$/.test(value) ? value : 'none';
}

export function cleanRef(value: unknown): string {
  if (typeof value !== 'string') return '';
  if (!/^[a-z0-9][a-z0-9_./-]{0,80}$/.test(value) || value.includes('..')) return '';
  return value;
}

export function refererHost(value: string | null | undefined): string {
  if (!value) return 'direct';
  try {
    const host = new URL(value).host.replace(/^www\./, '').toLowerCase();
    return /^[a-z0-9.-]{1,253}$/.test(host) ? host : 'direct';
  } catch {
    if (/^[a-z0-9.-]{1,253}$/.test(value) && value.includes('.')) return value.toLowerCase();
    return 'direct';
  }
}

export function deviceType(ua: string, mobileHint: string | null): 'desktop' | 'mobile' | 'tablet' {
  const s = ua.toLowerCase();
  if (/ipad|tablet|playbook|silk|kindle|android(?!.*mobile)/.test(s)) return 'tablet';
  if (mobileHint === '?1' || /mobi|iphone|ipod|android.+mobile|windows phone|webos/.test(s)) return 'mobile';
  return 'desktop';
}

export interface PointInput {
  event_type: string;
  path: string;
  go_slug?: string;
  go_target_host?: string;
  ref_page?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  referrer_host?: string;
  country?: string;
  device_type?: string;
  http_status?: number;
}

export interface DataPoint {
  indexes: string[];
  blobs: string[];
  doubles: number[];
}

export function buildPoint(input: PointInput): DataPoint | null {
  if (!EVENT_TYPES.includes(input.event_type as EventType)) return null;
  const path = normalisePath(input.path || '/');
  if (shouldIgnorePath(path)) return null;
  const status = Number.isFinite(input.http_status) ? Math.trunc(input.http_status as number) : 200;
  const country = input.country && /^[A-Z]{2}$/.test(input.country) ? input.country : 'XX';
  const device = input.device_type === 'mobile' || input.device_type === 'tablet' ? input.device_type : 'desktop';
  return {
    indexes: [input.event_type],
    blobs: [
      path,
      cleanToken(input.utm_source),
      cleanToken(input.utm_medium),
      cleanToken(input.utm_campaign),
      cleanToken(input.utm_content),
      refererHost(input.referrer_host),
      country,
      device,
      typeof input.go_slug === 'string' ? input.go_slug.slice(0, 64) : '',
      cleanRef(input.ref_page),
    ],
    doubles: [status >= 100 && status <= 599 ? status : 200, 1],
  };
}
