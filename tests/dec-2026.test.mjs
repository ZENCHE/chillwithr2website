import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { SITE_DESCRIPTION, SHOW_GREENFEED_CARD } from '../src/site-config.ts';
import { goTargets } from '../src/lib/go-targets.ts';
import { isLiveWindow, nextShowUtc } from '../src/lib/live-schedule.ts';
import { toDataPoint, utmOrNone, isStaticAsset, isBot, eventFromBeacon } from '../workers/cr2-analytics/src/schema.ts';

const banned = /[—–]|#ad|MHH Colony|TikTok|tiktok/i;

test('homepage description is 140 to 155 characters and does not name a platform', () => {
  assert.ok(SITE_DESCRIPTION.length >= 140 && SITE_DESCRIPTION.length <= 155, String(SITE_DESCRIPTION.length));
  assert.equal(banned.test(SITE_DESCRIPTION), false);
  assert.match(SITE_DESCRIPTION, /R2D2/);
  assert.match(SITE_DESCRIPTION, /ChillPill/);
  assert.match(SITE_DESCRIPTION, /15:00 UTC/);
  assert.doesNotMatch(SITE_DESCRIPTION, /YouTube|Spotify|TikTok/i);
});

test('tools page is gone and Green Feed stays off the public pages', () => {
  assert.equal(SHOW_GREENFEED_CARD, false);
  assert.equal(existsSync(new URL('../src/pages/tools.astro', import.meta.url)), false);
  assert.equal(existsSync(new URL('../src/pages/tools/index.md.ts', import.meta.url)), false);
  const copy = readFileSync(new URL('../src/lib/monetization.ts', import.meta.url), 'utf8');
  assert.equal(banned.test(copy), false);
  assert.doesNotMatch(copy, /Powering Chill with R2|Sponsored by Mosh/);
  assert.doesNotMatch(copy, /existing_partners|EXISTING PARTNERS/);
  assert.doesNotMatch(copy, /\/tools\/?|paid partner|fee discount|airdrop|monthly fee|#ad/i);
  assert.doesNotMatch(copy, /home_strip|TOOLS AND PARTNERS/);
});

test('partner boilerplate on home and partners does not say paid partner', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const home = read('../src/pages/index.astro');
  const partners = read('../src/pages/partners.astro');
  const episode = read('../src/pages/episodes/[slug]/index.astro');
  const header = read('../src/components/Header.astro');
  const copy = read('../src/lib/monetization.ts');
  const pages = read('../src/lib/pages.ts');
  const discovery = read('../src/lib/discovery.ts');
  const go = read('../src/lib/go.ts');
  const llms = read('../src/pages/llms.txt.ts');
  const rendered = [home, partners, episode, header, copy, pages, discovery, go, llms].join('\n');
  assert.doesNotMatch(rendered, /paid partner/i);
  assert.doesNotMatch(rendered, /\bpaid\b/i);
  assert.doesNotMatch(rendered, /\/tools\/?(?!\.css)/);
  assert.doesNotMatch(partners, /Tell us what you want to achieve/);
  assert.match(partners, /<p class="about-dek">Partner with us to reach the people who build and invest\.<\/p>/);
  assert.doesNotMatch(partners, /independent media for crypto, finance and tech|founding partner|founders and builders shaping Robinhood Chain/);
  assert.doesNotMatch(rendered, /powered by Mosh, our founding partner/);
  assert.match(partners, /Three steps to go live\./);
  assert.doesNotMatch(copy, /Powering Chill with R2|Sponsored by Mosh/);
  assert.doesNotMatch(episode, /EpisodeRail|episode-rail|Powering Chill with R2|Sponsored by Mosh/);
  assert.match(go, /disclosure: 'Mosh is a partner\.'/);
  assert.match(partners, /CR2 is powered by Mosh\./);
  assert.match(partners, /goHref\('mosh', 'footer'\)/);
  assert.match(partners, /Visit Mosh/);
  assert.doesNotMatch(partners, /EXISTING PARTNERS|Existing partners\.|existing-partners/);
  assert.match(partners, /following crypto, finance and tech\./);
  assert.doesNotMatch(partners, /following Robinhood Chain and onchain markets/);
});

test('episode pages do not render the Mosh partner sidebar', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const episode = read('../src/pages/episodes/[slug]/index.astro');
  const css = read('../src/styles/episode.css');
  const copy = read('../src/lib/monetization.ts');
  assert.equal(existsSync(new URL('../src/components/EpisodeRail.astro', import.meta.url)), false);
  assert.doesNotMatch(episode, /EpisodeRail|episode-rail|rail-card|Powering Chill with R2|Sponsored by Mosh|aria-label="Partner"/);
  assert.doesNotMatch(css, /episode-rail|rail-card|minmax\(0,\s*1fr\)\s*300px/);
  assert.doesNotMatch(copy, /Powering Chill with R2|Sponsored by Mosh|eyebrow: 'Partner'/);
  assert.match(episode, /episode-partner-line/);
  assert.match(episode, /partner\.partnerLabel/);
  assert.match(copy, /partnerLabel: 'Partner with CR2'/);
  assert.match(episode, /goHref\('mosh', 'footer'\)/);
  assert.match(css, /episode-hero-lead/);
  assert.match(css, /episode-hero-body/);
  const partners = read('../src/pages/partners.astro');
  assert.match(partners, /CR2 is powered by Mosh\./);
  assert.match(partners, /Visit Mosh/);
  const goPage = read('../src/pages/go/[slug].astro');
  const go = read('../src/lib/go.ts');
  assert.match(goPage, /GoRedirect/);
  assert.match(go, /mosh:/);
  assert.match(go, /destination: goTargets\.mosh/);
});

test('homepage has no tools strip and partners has no Existing partners section', () => {
  const home = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
  assert.equal(banned.test(home), false);
  assert.doesNotMatch(home, /TOOLS AND PARTNERS|Tools we mention on the show|tools-strip|ToolCards|Paid partner|not affiliated with Robinhood/);
  assert.match(home, /CR2 is powered by Mosh\./);
  assert.match(home, /goHref\('mosh', 'footer'\)/);
  const partners = readFileSync(new URL('../src/pages/partners.astro', import.meta.url), 'utf8');
  assert.equal(banned.test(partners), false);
  assert.doesNotMatch(partners, /existingPartnersHeading|existing-partners-title|EXISTING PARTNERS|Existing partners\./);
  assert.doesNotMatch(partners, />Paid partner<|>paid partner</i);
  assert.doesNotMatch(partners, /not affiliated with Robinhood|paid partner/i);
  const copy = readFileSync(new URL('../src/lib/monetization.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(partners, /Brands already working with Chill with R2/);
  assert.doesNotMatch(copy, /Brands already working with Chill with R2|existingPartners|EXISTING PARTNERS/);
});

test('partners audience map and guest brands replace the old visit stats and proof cards', () => {
  const partners = readFileSync(new URL('../src/pages/partners.astro', import.meta.url), 'utf8');
  const copy = readFileSync(new URL('../src/lib/monetization.ts', import.meta.url), 'utf8');
  const brands = readFileSync(new URL('../src/lib/brands.ts', import.meta.url), 'utf8');
  const data = readFileSync(new URL('../src/data.ts', import.meta.url), 'utf8');
  const map = readFileSync(new URL('../src/components/AudienceMap.astro', import.meta.url), 'utf8');
  assert.match(copy, /visitsTitle: 'Our main audience\.'/);
  assert.match(copy, /Based on X analytics and website traffic\./);
  for (const region of ['US', 'Canada', 'UK', 'EU (including Switzerland)', 'China', 'Singapore', 'Japan', 'UAE', 'Nigeria', 'India', 'Indonesia']) {
    assert.match(copy, new RegExp(region.replace(/[()]/g, '\\$&')));
  }
  assert.doesNotMatch(copy, /130 visits|Desktop share|Who visits the site|Cloudflare Web Analytics recorded/);
  assert.doesNotMatch(partners, /130 visits|Who visits the site|Guests have included|proof-row|permanent-proof|Brands already working|About the numbers|not affiliated with Robinhood|Powered by/);
  assert.match(partners, /audienceCopy\.visitsTitle/);
  assert.doesNotMatch(partners, /Who has been on CR2|Brands on CR2|Guests on CR2|brand-grid|guest-grid/);
  const home = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
  assert.match(home, /Who has been on CR2\./);
  assert.match(home, /Brands on CR2\./);
  assert.match(home, /Guests on CR2\./);
  assert.match(home, /brand-grid/);
  assert.match(home, /guest-grid/);
  assert.match(home, /Zona won the Open Category/);
  assert.doesNotMatch(map, /https?:\/\//);
  assert.match(map, /<svg/);
  assert.equal(banned.test(brands), false);
  assert.doesNotMatch(brands, /Nansen|Toon Protocol|M3LEE|Ajla Capital|Heeboo|DeFi Dojo|UV/i);
  assert.match(data, /handle: 'mil_itia'/);
  assert.match(data, /handle: 'marcellovtv'/);
  assert.match(data, /handle: 'honey8bb'/);
  assert.match(data, /handle: 'AndrewAsksHow'/);
  assert.match(data, /handle: 'phtevenstrong'/);
  assert.match(data, /handle: 'justinbebis'/);
  const required = ['Mosh', 'State of Blocks', 'Bubblemaps', 'Katana', 'Entropy Advisors', 'Mezzanine', 'PonderCorp', 'OpenSea', 'Blockworks', 'Clutch Markets / StonkBrokers', 'Zona', 'SlopCash', 'Umia Finance', 'AP Collective'];
  for (const name of required) assert.match(brands, new RegExp(`name: '${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'`));
  const entries = [...brands.matchAll(/guest: '([^']+)', mark: '([^']+)'/g)];
  assert.ok(entries.length >= required.length);
  for (const [, guest, mark] of entries) {
    assert.match(data, new RegExp(`handle: '${guest}'`));
    assert.match(data, new RegExp(mark.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  for (const logo of brands.matchAll(/logo: '(\/brands\/[^']+)'/g)) {
    assert.equal(existsSync(new URL('..' + '/public' + logo[1], import.meta.url)), true);
  }
});

test('go destinations are the confirmed December URLs', () => {
  assert.equal(goTargets.mosh, 'https://mosh.trade');
  assert.equal(goTargets.greenfeed, 'https://greenfeedhq.com');
  assert.equal(goTargets.youtube, 'https://www.youtube.com/@chillwithr2official');
  assert.equal(goTargets.spotify, 'https://open.spotify.com/show/5JWjx7TDqlVgUEwuuccipa');
  assert.equal(goTargets.x, 'https://x.com/chillwithr2');
});

test('live window is Tuesday and Thursday 14:45 to 17:00 UTC only', () => {
  assert.equal(isLiveWindow(new Date('2026-12-01T14:44:00Z')), false);
  assert.equal(isLiveWindow(new Date('2026-12-01T14:45:00Z')), true);
  assert.equal(isLiveWindow(new Date('2026-12-03T16:59:00Z')), true);
  assert.equal(isLiveWindow(new Date('2026-12-03T17:00:00Z')), false);
  assert.equal(isLiveWindow(new Date('2026-12-02T15:00:00Z')), false);
  const next = nextShowUtc(new Date('2026-12-01T18:00:00Z'));
  assert.equal(next.toISOString(), '2026-12-03T15:00:00.000Z');
});

test('analytics points follow the cr2_web_events blob order and drop raw user agents', () => {
  const point = toDataPoint({
    event_type: 'outbound_click',
    path: '/go/mosh/',
    go_slug: 'mosh',
    ref_page: 'ep16',
    utm_source: 'x',
    utm_medium: 'reply',
    utm_campaign: 'ep16',
    utm_content: 'cr2_live',
    referer_host: 't.co',
    country: 'US',
    device_type: 'desktop',
    http_status: 302
  });
  assert.deepEqual(point.indexes, ['outbound_click']);
  assert.deepEqual(point.blobs, ['/go/mosh/', 'x', 'reply', 'ep16', 'cr2_live', 't.co', 'US', 'desktop', 'mosh', 'ep16']);
  assert.deepEqual(point.doubles, [302, 1]);
  assert.equal(utmOrNone(''), 'none');
  assert.equal(isStaticAsset('/assets/studio-sign.svg'), true);
  assert.equal(isStaticAsset('/episodes/'), false);
  assert.equal(isBot('Mozilla/5.0 (compatible; Googlebot/2.1)'), true);
  const request = new Request('https://analytics.example/', { headers: { 'user-agent': 'Mozilla/5.0 (iPhone)', referer: 'https://t.co/abc' } });
  const event = eventFromBeacon({ event_type: 'pageview', path: '/partners', utm_source: '@X', referer_host: 't.co' }, request);
  assert.equal(event.path, '/partners/');
  assert.equal(event.utm_source, 'x');
  assert.equal(event.device_type, 'mobile');
  assert.equal(JSON.stringify(event).includes('iPhone'), false);
});
