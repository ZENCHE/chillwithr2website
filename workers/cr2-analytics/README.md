# CR2 first party web events

Cloudflare Worker that writes privacy safe web events to the D1 table `cr2_web_events`. It runs on `https://analytics.chillwithr2.com`, separately from the GitHub Pages site.

## Opt in on the site

The site emits the beacon script only when the build variable `PUBLIC_ANALYTICS_ENDPOINT` is set (GitHub repository variable, passed to the build in `.github/workflows/astro.yml`). Leave it unset and the built HTML contains no beacon at all. Cloudflare Web Analytics on the site is unchanged.

Production value: `https://analytics.chillwithr2.com`

## Privacy

- No IP address, cookie, visitor id or full User-Agent is stored. Device type (`desktop`, `mobile`, `tablet`) is derived and the User-Agent is dropped.
- No full query string. Only the four UTM values, lowercased and stripped to `[a-z0-9_]`, and a cleaned `ref` value.
- Visitors with Do Not Track (`DNT: 1`) or Global Privacy Control (`Sec-GPC: 1`) are never recorded. The site script also sends nothing when `navigator.doNotTrack` or `navigator.globalPrivacyControl` is set.
- Bots, prefetch requests and static assets are dropped.
- Beacons are stored only when their `Origin` is a site origin. In production (`ENVIRONMENT = "production"`) localhost origins are dropped.
- Retention: a daily cron deletes rows older than 400 days.

## Schema

`migrations/0001_create_cr2_web_events.sql`:

| Column | Notes |
| --- | --- |
| `id` | integer primary key |
| `ts` | Unix seconds |
| `event_type` | `pageview`, `outbound_click` or `live_redirect` (CHECK) |
| `path` | normalised path with trailing slash |
| `go_slug`, `ref_page` | for `/go/*` and `/live` |
| `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` | `none` when absent |
| `referer_host` | host only, `direct` when absent |
| `country` | from Cloudflare, `XX` when unknown |
| `device_type` | `desktop`, `mobile` or `tablet` (CHECK) |
| `http_status` | `200` for page views, `302` for redirects |

## Routes

- `POST /` accepts a JSON beacon (`text/plain` or JSON, at most 4 KB). Always responds `204`.
- `GET /go/mosh`, `/go/greenfeed`, `/go/youtube`, `/go/spotify` and `/go/x` return `302` with `Cache-Control: no-store`.
- `GET /live` during Tuesday and Thursday 14:45 to 17:00 UTC returns `302` to `https://x.com/chillwithr2` and logs `live_redirect`.
- If `ORIGIN` is set, other GETs are proxied there and logged as page views.

## Deploy (after R2D2 approves)

From this directory:

```bash
npx wrangler d1 create cr2-web-events
# paste the printed database_id into wrangler.toml (replaces REPLACE_WITH_D1_DATABASE_ID)
npx wrangler d1 migrations apply cr2-web-events --remote
npx wrangler deploy
```

`routes` uses a Custom Domain, so deploying creates the DNS record and certificate for `analytics.chillwithr2.com`. Then set the repository variable `PUBLIC_ANALYTICS_ENDPOINT=https://analytics.chillwithr2.com` and rebuild the site.

## Tests

`npm test` from the repo root runs `test/analytics.test.mjs`. It applies the real migration to an in memory SQLite database and checks writes, DNT and GPC, origin filtering, redirects, retention and the opt in guard in the site component.

## Weekly queries

Run with `npx wrangler d1 execute cr2-web-events --remote --command "<sql>"`.

```sql
-- 1. Daily page views, last 14 days
SELECT date(ts, 'unixepoch') AS day, count(*) AS pageviews
FROM cr2_web_events
WHERE event_type = 'pageview' AND ts > unixepoch() - 14 * 86400
GROUP BY day ORDER BY day;

-- 2. Page views by UTM, last 7 days
SELECT utm_source, utm_medium, utm_campaign, utm_content, count(*) AS pageviews
FROM cr2_web_events
WHERE event_type = 'pageview' AND ts > unixepoch() - 7 * 86400
GROUP BY utm_source, utm_medium, utm_campaign, utm_content
ORDER BY pageviews DESC;

-- 3. Top 15 landing paths
SELECT path, count(*) AS pageviews
FROM cr2_web_events
WHERE event_type = 'pageview' AND ts > unixepoch() - 7 * 86400
GROUP BY path ORDER BY pageviews DESC LIMIT 15;

-- 4. Outbound clicks and live redirects
SELECT event_type, go_slug, ref_page, count(*) AS events
FROM cr2_web_events
WHERE event_type IN ('outbound_click', 'live_redirect') AND ts > unixepoch() - 7 * 86400
GROUP BY event_type, go_slug, ref_page ORDER BY events DESC;

-- 5. Country and device
SELECT country, device_type, count(*) AS pageviews
FROM cr2_web_events
WHERE event_type = 'pageview' AND ts > unixepoch() - 7 * 86400
GROUP BY country, device_type ORDER BY pageviews DESC;
```
