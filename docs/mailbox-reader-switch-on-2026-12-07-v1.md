# Store mailbox reader switched on: 2026-12-07

Author: Claude (working for the owner, in the owner's session). The owner answered "Yes, go ahead" in that
session on Dec 6 2026 (Eastern) to the question "OK to give the store its own key to the contact@ mailbox?".

No source change. This is a runtime switch-on of the reader released in commits `c4b62f0` and `828d3b6`
(record: `docs/reply-desk-mailbox-reader-release-2026-12-04-v1.md`). Store source on shared `main` at the
time: `cb7c659`. The four commits since `10c1ede` do not touch the reader.

## Steps, all times UTC, Dec 7 2026

1. **Practice run, read only, 04:54.** The store's reader code ran on the owner's Mac against the real
   contact mailbox over an in-memory database, behind a network guard that allows only the token exchange
   and read calls. Two runs, 17 emails read, no errors, mailbox read in full, no call refused. Result: pass.
   No live row was written.
2. **Worker secrets, 04:55:26.** `MAILBOX_GOOGLE_CLIENT_ID`, `MAILBOX_GOOGLE_CLIENT_SECRET` and
   `MAILBOX_GOOGLE_REFRESH_TOKEN` were placed with `wrangler secret bulk` from stdin. Values were never
   printed or written to a file. Secret names on the Worker afterwards: 15 (was 12). The key is the
   existing sign-in for that one mailbox; it can also send and change mail, but the reader only reads.
3. **Switch, 04:55:33.** `settings.mailbox_read_v1` = `{"mode":"store","since":<switch-on time>}`. This is
   a direct database write: it is unattributed, and no actor is recorded for it. Home page 200 just before.
4. **First run, 04:55:39.** `mailbox_reader_state`: error none, read in full 04:55:39, bookmark set,
   listed 0 (no mail in the ten minutes before switch-on).

## Runtime settings (nonsecret)

- `settings.mailbox_read_v1` set as above. To switch off: delete that row.
- `settings.reply_delivery_v1` unchanged (`{"mode":"store"}`, since Dec 4). Three replies have since gone
  out through the store sender.

## Checks before switch-on

- The store mailbox's last three days (owner's Mac copy) held only supplier and vendor pitches, sent
  replies, and one customer reply already on the desk. No customer email was waiting unseen.

## Outstanding gaps

- No new customer email has arrived through the reader yet. The first one proves filing end to end.
- The second owner computer still imports mailbox email too. Both may run side by side; nothing is filed
  twice. It may be turned off only after the first real email is seen arriving through the store.
- The Changes page was not opened (no administrator session); the change-history import is run after the
  push and its rows are read from the database.
- The record commit `7f1798a` (Dec 4) built at 23:38:51 with `release-check` success at 23:38:50 and the
  home page at 200. Noted here because no earlier record names it.
