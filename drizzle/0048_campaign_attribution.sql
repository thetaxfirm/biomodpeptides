-- Campaign labels attach only to voluntarily submitted business records.
-- No page events, raw URLs, click IDs, IP addresses or contact details.
CREATE TABLE IF NOT EXISTS campaign_conversion_attribution (
  kind TEXT NOT NULL CHECK(kind IN ('contact','email_signup','checkout_contact','registration_request')),
  record_key TEXT NOT NULL,
  source TEXT NOT NULL,
  medium TEXT NOT NULL,
  campaign TEXT NOT NULL,
  content TEXT NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY(kind,record_key)
);
CREATE INDEX IF NOT EXISTS campaign_conversion_created ON campaign_conversion_attribution(created);
CREATE TABLE IF NOT EXISTS campaign_attribution_coverage (id INTEGER PRIMARY KEY CHECK(id=1), started_at INTEGER NOT NULL);
INSERT OR IGNORE INTO campaign_attribution_coverage(id,started_at) VALUES(1,unixepoch()*1000);
