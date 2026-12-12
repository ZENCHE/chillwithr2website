export interface GuestRequest { name:string; xHandle:string; email:string; project:string; message:string; honey:string; showDay?:string; turnstileToken?:string; }
export interface SponsorInquiry extends GuestRequest { website:string; }
export type DeliveryResult = { ok:true } | { ok:false; message:string };

const CONTACT_ENDPOINT = 'https://api.chillwithr2.com/contact';
const X_HOSTS = new Set(['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com']);
const TELEGRAM_HOSTS = new Set(['t.me', 'www.t.me', 'telegram.me', 'www.telegram.me']);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const X_NAME = /^[A-Za-z0-9_]{1,15}$/;
const TELEGRAM_NAME = /^[A-Za-z0-9_]{3,32}$/;
const SHOW_DAYS = ['Tuesday, 15:20 UTC', 'Thursday, 15:20 UTC', 'Either'];

export async function sendGuestRequest(endpoint:string, data:GuestRequest, fetcher:typeof fetch = fetch):Promise<DeliveryResult> {
  return sendContactRequest(endpoint, data, 'guest', fetcher);
}

export async function sendSponsorInquiry(endpoint:string, data:SponsorInquiry, fetcher:typeof fetch = fetch):Promise<DeliveryResult> {
  return sendContactRequest(endpoint, data, 'sponsor', fetcher);
}

function isRecord(value:unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function pathSegment(pathname:string): string {
  const segment = pathname.split('/').filter(Boolean)[0] ?? '';
  try { return decodeURIComponent(segment); } catch { return segment; }
}

function normalizeXHandle(raw:string): string | null {
  const value = raw.trim();
  if (!value) return '';
  let candidate = value;
  if (/^(https?:\/\/|((www|mobile)\.)?(x|twitter)\.com\/)/i.test(value)) {
    const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
    let url: URL;
    try { url = new URL(withScheme); } catch { return null; }
    if (!X_HOSTS.has(url.hostname.toLowerCase())) return null;
    candidate = pathSegment(url.pathname);
    if (!candidate) return null;
  }
  if (candidate.startsWith('@')) candidate = candidate.slice(1);
  if (!X_NAME.test(candidate)) return null;
  return `@${candidate}`;
}

function normalizeTelegram(value:string): string | null {
  let candidate = value;
  if (/^(https?:\/\/)?(www\.)?(t\.me|telegram\.me)\//i.test(value)) {
    const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
    let url: URL;
    try { url = new URL(withScheme); } catch { return null; }
    if (!TELEGRAM_HOSTS.has(url.hostname.toLowerCase())) return null;
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length !== 1) return null;
    candidate = pathSegment(url.pathname);
  }
  if (candidate.startsWith('@')) candidate = candidate.slice(1);
  if (!TELEGRAM_NAME.test(candidate)) return null;
  return `@${candidate}`;
}

function normalizeContact(raw:string, kind:'guest' | 'sponsor'): string | null {
  const value = raw.trim();
  if (!value || value.length > 254) return null;
  if (EMAIL.test(value)) return value;
  if (kind === 'guest') return normalizeTelegram(value);
  return null;
}

function normalizeWebsite(raw:string): string | null {
  const value = raw.trim();
  if (!value) return '';
  if (value.length > 200) return null;
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value.replace(/^\/\//, '')}`;
  let url: URL;
  try { url = new URL(withScheme); } catch { return null; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (!url.hostname.includes('.')) return null;
  return withScheme;
}

function fallbackError(status:number): string {
  return status === 429
    ? 'Too many attempts. Please wait a moment and try again.'
    : 'Your request wasn’t sent. Please try again shortly.';
}

async function sendContactRequest(endpoint:string, data:GuestRequest | SponsorInquiry, kind:'guest' | 'sponsor', fetcher:typeof fetch):Promise<DeliveryResult> {
  if (endpoint !== CONTACT_ENDPOINT) return { ok:false, message:'This form isn’t open yet. Please check back soon.' };
  if (data.honey) return { ok:false, message:'Unable to send this request. Please try again.' };
  const handle = normalizeXHandle(data.xHandle);
  const contact = normalizeContact(data.email, kind);
  const showDay = (data.showDay ?? '').trim();
  const sponsor = kind === 'sponsor' ? data as SponsorInquiry : null;
  const website = sponsor ? normalizeWebsite(sponsor.website) : '';
  const invalidDay = showDay !== '' && !SHOW_DAYS.includes(showDay);
  if (handle === null || (kind === 'guest' && handle === '') || contact === null || website === null || invalidDay || !data.name.trim() || data.name.length > 100 || !data.project.trim() || data.project.length > 160 || !data.message.trim() || data.message.length > 3000) return { ok:false, message:'Please complete the required fields with valid details.' };
  const payload: Record<string, string> = {
    kind,
    name: data.name.trim(),
    project: data.project.trim(),
    xHandle: handle,
    email: contact,
    message: data.message.trim(),
    _honey: '',
  };
  if (showDay) payload.showDay = showDay;
  if (website) payload.website = website;
  const token = (data.turnstileToken ?? '').trim();
  if (token) payload['cf-turnstile-response'] = token;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetcher(endpoint, {
      method:'POST', headers:{'Content-Type':'application/json', Accept:'application/json'}, signal:controller.signal,
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      let message = fallbackError(response.status);
      try {
        const result: unknown = await response.json();
        if (isRecord(result) && typeof result.error === 'string' && result.error.trim()) message = result.error.trim().slice(0, 300);
      } catch { /* keep the fallback copy */ }
      return { ok:false, message };
    }
    const result: unknown = await response.json();
    if (isRecord(result) && (result.ok === true || result.success === true || result.success === 'true')) return { ok:true };
    return { ok:false, message:'Your request wasn’t confirmed. Your details are still here; please try again later.' };
  } catch {
    return { ok:false, message:'We couldn’t confirm delivery. Check your connection and try again. Your details are still here.' };
  } finally { clearTimeout(timeout); }
}
