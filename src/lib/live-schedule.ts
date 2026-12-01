// Tue/Thu live window for /live. Keep the same bounds in workers/cr2-analytics/src/schema.ts.
const SHOW_DAYS = new Set([2, 4]); // Tuesday, Thursday
const WINDOW_START = 14 * 60 + 45;
const WINDOW_END = 17 * 60;
const SHOW_START = 15 * 60;

export function utcMinutes(now: Date): number {
  return now.getUTCHours() * 60 + now.getUTCMinutes();
}

/** Inclusive of 14:45 UTC, exclusive of 17:00 UTC, Tuesday and Thursday only. */
export function isLiveWindow(now: Date): boolean {
  if (!SHOW_DAYS.has(now.getUTCDay())) return false;
  const mins = utcMinutes(now);
  return mins >= WINDOW_START && mins < WINDOW_END;
}

/** Next Tuesday or Thursday at 15:00 UTC, strictly after `now`. */
export function nextShowUtc(now: Date): Date {
  for (let i = 0; i < 8; i++) {
    const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + i, 0, 0, 0, 0));
    if (!SHOW_DAYS.has(day.getUTCDay())) continue;
    const start = new Date(day.getTime() + SHOW_START * 60 * 1000);
    if (start.getTime() > now.getTime()) return start;
  }
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 7, 15, 0, 0, 0));
}
