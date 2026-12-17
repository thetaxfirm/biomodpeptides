-- Announcement emails (owner request, Dec 16 2026: the rewards launch email to every customer, seen by
-- him before it is sent). One row per campaign and address, so nobody is mailed twice, and a list of
-- addresses that asked to stop. Creating these tables sends nothing and changes no customer record.
CREATE TABLE IF NOT EXISTS announcement_sends (
 campaign TEXT NOT NULL,
 email TEXT NOT NULL CHECK(email = lower(trim(email)) AND length(email) BETWEEN 6 AND 254),
 name TEXT NOT NULL DEFAULT '',
 token TEXT NOT NULL UNIQUE CHECK(length(token) = 36),
 status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','sent','failed')),
 provider_id TEXT,
 attempts INTEGER NOT NULL DEFAULT 0,
 created INTEGER NOT NULL,
 updated INTEGER NOT NULL,
 PRIMARY KEY(campaign,email)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS announcement_sends_queue ON announcement_sends(campaign,status,created);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS mail_optouts (
 email TEXT PRIMARY KEY NOT NULL CHECK(email = lower(trim(email)) AND length(email) BETWEEN 6 AND 254),
 source TEXT NOT NULL,
 created INTEGER NOT NULL
);
