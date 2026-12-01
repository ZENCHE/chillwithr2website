# CR2 unsampled web events

Cloudflare Worker for the `cr2_web_events` Analytics Engine dataset. Deploy it separately from the GitHub Pages site.

The static site sends `navigator.sendBeacon` POSTs to `PUBLIC_ANALYTICS_ENDPOINT` when that build variable is set. Leave it unset and the beacon is a no-op. Cloudflare Web Analytics on the site is unchanged.

## What it stores

One Analytics Engine point per accepted event:

- index: `event_type` (`pageview`, `outbound_click`, `live_redirect`)
- blobs: `path`, `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `referer_host`, `country`, `device_type`, `go_slug`, `ref_page`
- doubles: `http_status`, `1`

Empty UTM values are stored as `none`. Missing referrers are `direct`. Country comes from `request.cf.country` or `XX`.

It does not store IP addresses, cookies, full query strings, or full User-Agent strings. Bots, prefetch, and static assets are dropped. Only `GET` proxy logs and beacon `POST`s are written.

## Routes

- `POST /` accepts a JSON beacon (`text/plain` or JSON). Responds `204`.
- `GET /go/mosh`, `/go/nansen`, `/go/greenfeed`, `/go/youtube`, `/go/spotify`, `/go/x` return `302` with `Cache-Control: no-store` and `Referrer-Policy: no-referrer-when-downgrade`.
- `GET /live` during Tuesday and Thursday 14:45 to 17:00 UTC returns `302` to `https://x.com/chillwithr2` and logs `live_redirect`.
- If `ORIGIN` is set, other GETs are proxied there and logged as pageviews.

GitHub Pages cannot emit a real `302`. The Astro `/go/*` and `/live` pages are the static fallback. Point those paths at this Worker when you want the HTTP status itself.

## Deploy

From this directory:

```bash
npx wrangler deploy
```

Then set the site build variable `PUBLIC_ANALYTICS_ENDPOINT` to the Worker URL.

Create the dataset by deploying once. The binding name is `CR2_WEB_EVENTS` and the dataset name is `cr2_web_events`.

## Weekly queries

Run these against `cr2_web_events` for the Sunday 15:00 UTC stats. Bots are already excluded at write time.

```sql
-- 1. Daily pageviews, last 14 days
SELECT toDate(timestamp) AS day, SUM(_sample_interval) AS pageviews
FROM cr2_web_events
WHERE index1 = 'pageview' AND timestamp > NOW() - INTERVAL '14' DAY
GROUP BY day
ORDER BY day;

-- 2. Pageviews by UTM
SELECT blob2 AS utm_source, blob3 AS utm_medium, blob4 AS utm_campaign, blob5 AS utm_content, SUM(_sample_interval) AS pageviews
FROM cr2_web_events
WHERE index1 = 'pageview' AND timestamp > NOW() - INTERVAL '7' DAY
GROUP BY utm_source, utm_medium, utm_campaign, utm_content
ORDER BY pageviews DESC;

-- 3. Top 15 landing paths
SELECT blob1 AS path, SUM(_sample_interval) AS pageviews
FROM cr2_web_events
WHERE index1 = 'pageview' AND timestamp > NOW() - INTERVAL '7' DAY
GROUP BY path
ORDER BY pageviews DESC
LIMIT 15;

-- 4. Outbound clicks and live redirects
SELECT index1 AS event_type, blob9 AS go_slug, blob10 AS ref_page, SUM(_sample_interval) AS events
FROM cr2_web_events
WHERE index1 IN ('outbound_click', 'live_redirect') AND timestamp > NOW() - INTERVAL '7' DAY
GROUP BY event_type, go_slug, ref_page
ORDER BY events DESC;

-- 5. Country and device, with Romania called out
SELECT blob7 AS country, blob8 AS device_type, SUM(_sample_interval) AS pageviews
FROM cr2_web_events
WHERE index1 = 'pageview' AND timestamp > NOW() - INTERVAL '7' DAY
GROUP BY country, device_type
ORDER BY pageviews DESC;
```
