-- First party web events for chillwithr2.com.
-- Privacy: no IP address, no cookie or visitor id, no full User-Agent (device_type only),
-- no full query string (only the four UTM values, cleaned). DNT and GPC visitors are never written.
-- Retention: the Worker's daily cron deletes rows older than 400 days.

CREATE TABLE IF NOT EXISTS cr2_web_events (
  id INTEGER PRIMARY KEY,
  ts INTEGER NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('pageview', 'outbound_click', 'live_redirect')),
  path TEXT NOT NULL CHECK (length(path) BETWEEN 1 AND 256),
  go_slug TEXT NOT NULL DEFAULT '',
  ref_page TEXT NOT NULL DEFAULT '',
  utm_source TEXT NOT NULL DEFAULT 'none',
  utm_medium TEXT NOT NULL DEFAULT 'none',
  utm_campaign TEXT NOT NULL DEFAULT 'none',
  utm_content TEXT NOT NULL DEFAULT 'none',
  referer_host TEXT NOT NULL DEFAULT 'direct',
  country TEXT NOT NULL DEFAULT 'XX',
  device_type TEXT NOT NULL CHECK (device_type IN ('desktop', 'mobile', 'tablet')),
  http_status INTEGER NOT NULL DEFAULT 200
);

CREATE INDEX IF NOT EXISTS idx_cr2_web_events_ts ON cr2_web_events (ts);
CREATE INDEX IF NOT EXISTS idx_cr2_web_events_type_ts ON cr2_web_events (event_type, ts);
CREATE INDEX IF NOT EXISTS idx_cr2_web_events_campaign_ts ON cr2_web_events (utm_campaign, ts);
