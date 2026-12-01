import test from 'node:test';
import assert from 'node:assert/strict';
import { isLiveWindow, nextShowStart, formatShowInstant } from '../src/lib/live-window.ts';
import { goLinks } from '../src/lib/go-links.ts';
import { plainRole } from '../src/lib/plain-role.ts';
import { analyticsBootstrap } from '../src/lib/analytics-bootstrap.ts';
import { SITE_DESCRIPTION, SHOW_GREENFEED_CARD } from '../src/site-config.ts';
import { buildPoint, cleanToken, deviceType, isBot, normalisePath, shouldIgnorePath } from '../workers/cr2-analytics/src/event.ts';
import { GO_DESTINATIONS, isLiveWindow as workerWindow } from '../workers/cr2-analytics/src/destinations.ts';

const at = (iso) => new Date(iso);

test('homepage description is 140 to 155 characters and names both hosts', () => {
  assert.ok(SITE_DESCRIPTION.length >= 140 && SITE_DESCRIPTION.length <= 155, SITE_DESCRIPTION.length + ' ' + SITE_DESCRIPTION);
  assert.match(SITE_DESCRIPTION, /R2D2/);
  assert.match(SITE_DESCRIPTION, /ChillPill/);
  assert.match(SITE_DESCRIPTION, /15:00 UTC/);
  assert.doesNotMatch(SITE_DESCRIPTION, /YouTube|Spotify|TikTok|—|–/);
});

test('green feed cards stay hidden until cutover', () => {
  assert.equal(SHOW_GREENFEED_CARD, false);
});

test('live window is Tuesday and Thursday 14:45 to 17:00 UTC', () => {
  assert.equal(isLiveWindow(at('2026-12-01T14:44:00Z')), false); // Tuesday
  assert.equal(isLiveWindow(at('2026-12-01T14:45:00Z')), true);
  assert.equal(isLiveWindow(at('2026-12-01T16:59:00Z')), true);
  assert.equal(isLiveWindow(at('2026-12-01T17:00:00Z')), false);
  assert.equal(isLiveWindow(at('2026-12-03T15:30:00Z')), true); // Thursday
  assert.equal(isLiveWindow(at('2026-12-02T15:30:00Z')), false); // Wednesday
  assert.equal(workerWindow(at('2026-12-03T15:30:00Z')), true);
  assert.equal(workerWindow(at('2026-12-02T15:30:00Z')), false);
});

test('next show is the following Tuesday or Thursday at 15:00 UTC', () => {
  assert.equal(nextShowStart(at('2026-12-01T14:00:00Z')).toISOString(), '2026-12-01T15:00:00.000Z');
  assert.equal(nextShowStart(at('2026-12-01T17:30:00Z')).toISOString(), '2026-12-03T15:00:00.000Z');
  assert.equal(nextShowStart(at('2026-12-04T18:00:00Z')).toISOString(), '2026-12-08T15:00:00.000Z');
  assert.equal(formatShowInstant(nextShowStart(at('2026-12-01T14:00:00Z'))), 'Tue 1 Dec 2026, 15:00 UTC');
  assert.doesNotMatch(formatShowInstant(nextShowStart(at('2026-12-01T14:00:00Z'))), /—|–/);
});

test('go destinations match the worker map', () => {
  for (const link of goLinks) assert.equal(GO_DESTINATIONS[link.slug], link.href);
  assert.equal(Object.keys(GO_DESTINATIONS).sort().join(), 'greenfeed,mosh,nansen,spotify,x,youtube');
});

test('plain roles drop hyphens the partners grid is not allowed to show', () => {
  assert.equal(plainRole('Co-founder, Mosh · CEO, UV'), 'co founder, Mosh · CEO, UV');
  assert.equal(plainRole('Head of Data, Entropy Advisors · ex-21Shares'), 'Head of Data, Entropy Advisors · formerly of 21Shares');
  assert.doesNotMatch(plainRole('Co-founder, Nova Gaming Guild'), /-/);
});

test('analytics bootstrap beacons only when an endpoint is set and still redirects', () => {
  const script = analyticsBootstrap({ endpoint: '', go: { mosh: 'https://mosh.trade' }, liveUrl: 'https://x.com/chillwithr2' });
  assert.match(script, /sendBeacon/);
  assert.match(script, /if\(!cfg\.endpoint\)return/);
  assert.match(script, /location\.replace/);
  assert.doesNotMatch(script, /—|–|#ad/);
});

test('analytics points drop raw query strings and unknown utm values', () => {
  assert.equal(cleanToken('x'), 'x');
  assert.equal(cleanToken('Not Valid'), 'none');
  assert.equal(normalisePath('/Episodes/Foo'), '/episodes/foo/');
  assert.equal(shouldIgnorePath('/assets/logo.svg'), true);
  assert.equal(isBot('Mozilla/5.0 (compatible; Googlebot/2.1)'), true);
  assert.equal(deviceType('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', null), 'mobile');
  const point = buildPoint({
    event_type: 'pageview',
    path: '/episodes/ep-16/?utm_source=x&email=a@b.c',
    utm_source: 'x',
    utm_medium: 'reply',
    utm_campaign: 'ep16',
    utm_content: 'cr2_live',
    referrer_host: 'https://t.co/abc',
    country: 'US',
    device_type: 'desktop',
    http_status: 200,
  });
  assert.deepEqual(point.indexes, ['pageview']);
  assert.equal(point.blobs[0], '/episodes/ep-16/');
  assert.equal(point.blobs[1], 'x');
  assert.equal(point.blobs[5], 't.co');
  assert.equal(point.blobs.join(' '), point.blobs.join(' ').replace(/@/, ''));
  assert.equal(point.doubles[1], 1);
  assert.equal(buildPoint({ event_type: 'nope', path: '/' }), null);
  assert.equal(buildPoint({ event_type: 'pageview', path: '/favicon.ico' }), null);
});
