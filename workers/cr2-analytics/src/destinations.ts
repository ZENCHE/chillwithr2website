// Keep in sync with src/lib/go-links.ts and LIVE_STREAM_URL in src/site-config.ts.
export const GO_DESTINATIONS: Record<string, string> = {
  mosh: 'https://mosh.trade',
  nansen: 'https://nsn.ai/R2D2zen',
  greenfeed: 'https://greenfeedhq.com',
  youtube: 'https://www.youtube.com/@chillwithr2official',
  spotify: 'https://open.spotify.com/show/5JWjx7TDqlVgUEwuuccipa',
  x: 'https://x.com/chillwithr2',
};

export const LIVE_STREAM_URL = 'https://x.com/chillwithr2';
export const SHOW_DAYS = [2, 4];
export const LIVE_WINDOW_START_MIN = 14 * 60 + 45;
export const LIVE_WINDOW_END_MIN = 17 * 60;

export function isLiveWindow(now: Date): boolean {
  if (!SHOW_DAYS.includes(now.getUTCDay())) return false;
  const mins = now.getUTCHours() * 60 + now.getUTCMinutes();
  return mins >= LIVE_WINDOW_START_MIN && mins < LIVE_WINDOW_END_MIN;
}

export function hostOf(url: string): string {
  try { return new URL(url).host.replace(/^www\./, ''); }
  catch { return ''; }
}
