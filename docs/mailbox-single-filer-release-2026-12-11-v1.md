# Reply desk: the store files every customer email itself, also one a computer hands over (v1)

Date: December 11, 2026. Author: Claude (the owner asked which is better the same evening; this is the answer,
made in the store).

## Change

The store has read its own mailbox every five minutes since December 7
(`docs/mailbox-reader-switch-on-2026-12-07-v1.md`). A second owner computer still watches the same mailbox and
hands an email to the desk when it notices it first. Since December 7 that was 3 new requests and 1 reply,
against 25 new requests through the store's own reader, and those four were filed the computer's way: the text
cut at the first quoted or forwarded part, and no note of the files that came with the email. That is why
support could not see a customer's files on December 11 (`docs/request-attachments-release-2026-12-11-v2.md`).

Asked whether that computer's import should be turned off, the owner asked which is better. The answer he was
given: the store should be the only one that files, and that should not depend on a computer being switched
off or left on. This change does it in the store.

- When a computer hands over an email (`mailbox_inquiries` on the reply bridge) while the store reads its own
  mailbox, the store reads that email itself, from the mailbox, by its identifier, and files it exactly as its
  five-minute read would: the same text, the same note of the files, the same rules for list mail, automatic
  mail and spam, and the same name in the change history ("Store mailbox reader").
- It leaves its usual note that the email is handled, so the five-minute read does not read it a second time.
- Whatever the store does not put on the desk itself is filed as the computer gave it, exactly as before this
  change, so nothing a computer brings is dropped: everything while the switch is off
  (`settings.mailbox_read_v1`) or the mailbox key does not work, mail from before the switch-on, mail the
  store's rules leave out, mail the reader has already dealt with (the desk's own check keeps it from being
  filed twice), an email the mailbox would not give just then, and anything past eight in one hand-over.
- The answer to the computer has the same shape and the same counts as before. A list the door refuses is
  refused as before.
- The mailbox is only read: one key exchange and at most eight single-email reads per hand-over, none at all
  for an email the reader already has a note for. A mailbox that does not answer is not asked again in the
  same hand-over. The reader's bookmark, its red alarm on the desk and its alert to the owner stay with the
  five-minute read.
- No migration. Emails already on the desk are not rewritten.

Files: lib/mailbox-reader.ts (fileHandedOver), lib/request-replies.ts (the bridge door), lib/request-mailbox.ts
(comment only). Tests: tests/mailbox-reader-v1.cjs.

## Verification

- `npm run check:release`: TypeScript and 186 isolated suites pass. `BIOMOD_DEPLOY=true npm run build` passes.
- New cases in `tests/mailbox-reader-v1.cjs`, with the suite's stand-in mailbox: a handed-over email is filed
  with the store's own reading and its file note, under the store's name, with one staff alert, and the
  five-minute read does not read it again; a forwarded email keeps the part it forwards; a second email joins
  its open conversation; through the bridge door the answer keeps its shape and counts; an email from before
  the switch-on, list mail, a sent reply, an email already on the desk and everything past eight are handed
  back and filed as given; nothing is read or filed while the switch is off, before the reader has taken over,
  without a key, with a refused key or when the mailbox refuses, is busy, does not answer or gives another
  email; a list the door refuses is still refused. Across the whole suite the mailbox is only ever read.
- The new code was broken on purpose in 18 ways (for example: never files itself, files while switched off,
  keeps list mail, drops what it was meant to hand back, keeps asking a silent mailbox). The suite failed each
  time and passes on the real code.
- Read-only look at the live store before the change: for the most recent email the second computer filed
  first, the store's reader holds its own note under the same identifier, with the same received time (0 ms
  apart). So an email that computer hands over can be found in the mailbox by the identifier it sends.
- Live: commit `5f1def3` was deployed by Workers Builds as version `d5c35e3c-b5e8-408f-804c-750e54a935c4`
  (December 12, 03:17 UTC); the GitHub release check passed. Read-only checks after it: the home page, `/shop`
  and `/api/store/state` answer 200; `/admin` goes to sign-in; the bridge address answers 401 without its key,
  as before.
- The store's own log, watched for three minutes on the new version (03:18 to 03:21 UTC), answer codes only:
  all 154 calls from a computer's bridge were answered 200 and nothing was thrown; the five-minute mailbox read
  at 03:20 ran clean. Its state afterwards: last full read 03:20:39 UTC, no error, no alert, nothing waiting.
- Gap: no email has been handed over since the release, so the new path has not yet run on a real email. A
  second read-only look at 03:53 UTC: no mailbox request and no reader note since the release, last full read
  03:50:39 UTC, no error, no alert. From 03:18 UTC on December 12, every new mailbox email should show "Store
  mailbox reader" in the change history. An entry by "Jarvis mailbox import" after that moment means the store
  handed one back, which is worth a look at why.
- Not changed: the second computer and its import. It can stay on or be switched off; the desk shows the same
  either way.

## Biomod Pro

Carried over: Biomod Pro store release v9 (`docs/biomodpro-store-v9.md` in that repository), published December
11, 2026 as Worker version `6bf7efea-b154-4d10-bf37-9fd24de66041`. The merge had no clashes (`e990d57`), there
was no database update, and the grown suite passes in its gate (TypeScript and 122 isolated suites; built
store 17 passed, 0 failed). It went third that evening, after the cart fix (v7) and the logo update (v8).
Nothing a Biomod Pro visitor or staff member sees changed: that store has no mailbox key, its mailbox switch is
not set and it has no bridge key, so no computer hands it mail and its bridge address answers 503 "Reply bridge
unavailable." as before. The code is in place for the day that store reads a mailbox of its own. Checked live,
look-only: its shop pages, admin sign-in, store state and bridge address answer as they did before. The pages
whose content changed (the admin sign-in and the test address's home page) differ only in script file names
and the build number; read side by side with the previous version, they are the same once the new names are
put in.
