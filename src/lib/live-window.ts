// Tue/Thu livestream window. Times are UTC. Keep these constants in sync with
// the inline bootstrap (it receives them as config) and workers/cr2-analytics.
export const SHOW_DAYS = [2, 4] as const; // Tuesday, Thursday
export const SHOW_HOUR_UTC = 15;
export const LIVE_WINDOW_START_MIN = 14 * 60 + 45;
export const LIVE_WINDOW_END_MIN = 17 * 60;

export function isLiveWindow(now: Date): boolean {
  if (!SHOW_DAYS.includes(now.getUTCDay() as 2 | 4)) return false;
  const mins = now.getUTCHours() * 60 + now.getUTCMinutes();
  return mins >= LIVE_WINDOW_START_MIN && mins < LIVE_WINDOW_END_MIN;
}

// Next Tuesday or Thursday at 15:00 UTC strictly after `now`.
export function nextShowStart(now: Date): Date {
  const base = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), SHOW_HOUR_UTC, 0, 0);
  for (let i = 0; i < 8; i++) {
    const probe = new Date(base + i * 86_400_000);
    if (SHOW_DAYS.includes(probe.getUTCDay() as 2 | 4) && probe.getTime() > now.getTime()) return probe;
  }
  return new Date(base + 7 * 86_400_000);
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatShowInstant(when: Date): string {
  return `${WEEKDAYS[when.getUTCDay()]} ${when.getUTCDate()} ${MONTHS[when.getUTCMonth()]} ${when.getUTCFullYear()}, ${String(SHOW_HOUR_UTC).padStart(2, '0')}:00 UTC`;
}
