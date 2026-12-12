# CR2 contact forms Worker

Cloudflare Worker behind `https://api.chillwithr2.com/contact`. It receives the guest request form (`/book/`) and the partnership enquiry form (`/partners/` and the homepage), stores each submission in KV for 90 days and emails it to the CR2 inbox.

## Request checks, in order

Every check fails closed. Nothing is stored or emailed unless all of them pass.

| Check | Failure |
| --- | --- |
| `Origin` header is on the allow-list | `403 Forbidden origin.` |
| `FORMS_TO`, `TURNSTILE_SECRET_KEY`, KV and email bindings are configured | `503` |
| Rate limit: 5 POSTs per 60 seconds per client (salted SHA-256 of `CF-Connecting-IP`) | `429` with `Retry-After: 60` |
| Body is JSON or urlencoded and at most 16 KB | `400` or `413` |
| Honeypot field `_honey` is empty | `400` |
| Turnstile token present (`cf-turnstile-response`) | `400` |
| Turnstile Siteverify succeeds and, in production, the hostname is a site hostname | `403` |
| Field validation | `400` with per-field `errors` |

### Origins

- Production (`ENVIRONMENT = "production"`): only the origins in `ALLOWED_ORIGINS` (`https://chillwithr2.com`, `https://www.chillwithr2.com`). Any localhost entry is dropped even if configured.
- Any other `ENVIRONMENT` (for example `wrangler dev --env dev`): the same list plus `http://localhost:4321` and `http://127.0.0.1:4321`.

### Rate limiting

Uses the Workers Rate Limiting binding `FORMS_RATE_LIMITER` (5 per 60 s). If the binding is missing, a KV counter in `CR2_FORMS` (`rl:<hash>:<minute>`, 120 s TTL) is used instead. The raw IP address is never stored.

## Configuration

| Name | Kind | Where |
| --- | --- | --- |
| `FORMS_TO` | secret | `wrangler secret put FORMS_TO`. The delivery inbox. Never commit it. It must be a verified Email Routing destination on the zone. |
| `TURNSTILE_SECRET_KEY` | secret | `wrangler secret put TURNSTILE_SECRET_KEY` |
| `ENVIRONMENT` | var | `production` in `wrangler.toml` |
| `ALLOWED_ORIGINS` | var | comma separated site origins |
| `FORMS_FROM` | var | sender on the site domain, `forms@chillwithr2.com` |
| `CR2_FORMS` | KV binding | submissions, 90 day TTL (`expirationTtl: 7776000`) |
| `FORMS_RATE_LIMITER` | rate limit binding | 5 per 60 s |
| `SEND_EMAIL` | send_email binding | Cloudflare Email Routing |

The site side needs the public Turnstile site key at build time as `PUBLIC_TURNSTILE_SITE_KEY` (a GitHub repository variable). Without it the forms render no widget and the Worker rejects submissions with `400`, so set the site key and rebuild the site before this Worker goes live.

## Local development

Create `.dev.vars` in this folder (it is git ignored):

```
FORMS_TO=you@example.com
TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA
```

The secret above is the Cloudflare Turnstile test secret that always passes. Then:

```bash
npx wrangler dev --env dev
```

## Tests

From the repo root, `npm test` runs `workers/cr2-forms/test/forms.test.mjs` with the rest of the suite. The tests cover the origin allow-list, localhost in production, Turnstile pass, fail and outage, rate limiting, the 90 day TTL, missing secrets and field validation. They also fail if any non placeholder inbox address appears in this folder.

## Stored record

`sub:<epoch ms>:<kind>:<random>` holds the submitted fields, `receivedAt`, `origin`, `country` (from Cloudflare), `emailed` and `emailError`. No IP address and no User-Agent.

## Smoke tests after deploy

```bash
# Foreign origin: expect 403
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://api.chillwithr2.com/contact \
  -H 'Origin: https://evil.example' -H 'Content-Type: application/json' --data '{}'

# Allowed origin, no Turnstile token: expect 400
curl -s -w '\n%{http_code}\n' -X POST https://api.chillwithr2.com/contact \
  -H 'Origin: https://chillwithr2.com' -H 'Content-Type: application/json' \
  --data '{"kind":"guest","name":"Smoke","project":"Test","email":"smoke@example.com","message":"test"}'

# Rate limit: the 6th request inside a minute returns 429
for i in 1 2 3 4 5 6; do curl -s -o /dev/null -w '%{http_code} ' -X POST https://api.chillwithr2.com/contact \
  -H 'Origin: https://chillwithr2.com' -H 'Content-Type: application/json' --data '{}'; done; echo
```

A full end to end check needs a real Turnstile token, so submit the live `/book/` form once and confirm the email arrives in the inbox R2D2 configured.
