# cr2 analytics worker

Unsampled logger for chillwithr2.com. Writes to the Workers Analytics Engine dataset `cr2_web_events`. Deploy this on its own. It does not change the GitHub Pages build.

## What it accepts

- `POST /collect` from the site beacon (`PUBLIC_ANALYTICS_ENDPOINT`). No-op on the site when that variable is unset. The beacon sends `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, the path, and a referrer host. It does not send IP addresses, cookies, or the raw user agent.
- `GET /go/:slug` returns HTTP 302 with `Cache-Control: no-store` and `Referrer-Policy: no-referrer-when-downgrade`, then logs `outbound_click`. Slugs: `mosh`, `nansen`, `greenfeed`, `youtube`, `spotify`, `x`.
- `GET /live` during Tuesday and Thursday 14:45 to 17:00 UTC returns 302 to the active livestream and logs `live_redirect`.
- `POST /partner` forwards a partnership enquiry to the `PARTNER_WEBHOOK_URL` secret. The body is not written to Analytics Engine. The route returns 503 until the secret is set.
- Optional `ORIGIN` (the GitHub Pages host, not the proxied zone) turns the worker into an edge proxy that logs other GET pageviews.

Static assets, prefetch, HEAD, and known bots are not logged.

## Analytics Engine columns

`index1` is `event_type`. Blobs, in order: path, utm_source, utm_medium, utm_campaign, utm_content, referer_host, country, device_type, go_slug, ref_page. Doubles: http_status, then 1.

Empty UTM values are stored as `none`.

## Deploy

```bash
cd workers/cr2-analytics
npx wrangler deploy
npx wrangler secret put PARTNER_WEBHOOK_URL
```

Point the site build at the worker with `PUBLIC_ANALYTICS_ENDPOINT=https://<worker>/collect`. Use `PUBLIC_FORM_ENDPOINT=https://<worker>/partner` when the webhook secret is set. That removes the FormSubmit inbox from the partnership form bundle.

## Weekly queries

```sql
SELECT toDate(timestamp) AS day, SUM(_sample_interval) AS views
FROM cr2_web_events
WHERE index1 = 'pageview' AND timestamp > NOW() - INTERVAL '14' DAY
GROUP BY day ORDER BY day;

SELECT blob2 AS utm_source, blob3 AS utm_medium, blob4 AS utm_campaign, blob5 AS utm_content, SUM(_sample_interval) AS views
FROM cr2_web_events
WHERE index1 = 'pageview' AND timestamp > NOW() - INTERVAL '7' DAY
GROUP BY utm_source, utm_medium, utm_campaign, utm_content
ORDER BY views DESC;

SELECT blob1 AS path, SUM(_sample_interval) AS views
FROM cr2_web_events
WHERE index1 = 'pageview' AND timestamp > NOW() - INTERVAL '7' DAY
GROUP BY path ORDER BY views DESC LIMIT 15;

SELECT index1 AS event_type, blob9 AS go_slug, blob10 AS ref_page, SUM(_sample_interval) AS clicks
FROM cr2_web_events
WHERE index1 IN ('outbound_click', 'live_redirect') AND timestamp > NOW() - INTERVAL '7' DAY
GROUP BY event_type, go_slug, ref_page ORDER BY clicks DESC;

SELECT blob7 AS country, blob8 AS device_type, SUM(_sample_interval) AS views
FROM cr2_web_events
WHERE index1 = 'pageview' AND timestamp > NOW() - INTERVAL '7' DAY
GROUP BY country, device_type ORDER BY views DESC;
```

Discount `RO` when judging audience lift. It can include team checks.
