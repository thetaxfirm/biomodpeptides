-- The store reads its own contact mailbox, so no computer has to be on for a customer email to reach the reply desk.
-- Run state and the identifiers of messages already handled. No addresses, no subjects, no message text.
-- These rows are rewritten every few minutes, so both tables stay outside the change history on purpose.
CREATE TABLE IF NOT EXISTS mailbox_reader_state (
 id INTEGER PRIMARY KEY CHECK(id=1),
 started INTEGER NOT NULL,
 since INTEGER NOT NULL,
 checked INTEGER,
 attempted INTEGER,
 alerted INTEGER,
 error TEXT,
 summary TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(summary))
);
CREATE TABLE IF NOT EXISTS mailbox_reader_seen (
 message_id TEXT PRIMARY KEY NOT NULL,
 received INTEGER NOT NULL,
 outcome TEXT NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0,
 updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS mailbox_reader_seen_received ON mailbox_reader_seen(received);
