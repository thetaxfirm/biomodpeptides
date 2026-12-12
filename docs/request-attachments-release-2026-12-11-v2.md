# Reply desk: files show for every mailbox email, whoever filed it (v2)

Date: December 11, 2026. Author: Claude (owner request, from the support team).

## Change

An hour after v1 went live, support still could not see the files on an email already on the desk. v1 makes
its links from the note the store's own mailbox reader writes into an email's text ("[File attached: …]"). An
email filed by the second owner computer's mailbox import (see `docs/mailbox-reader-switch-on-2026-12-07-v1.md`)
has no such note, so the desk showed nothing for it, although the email sits in the store mailbox with its
files. Since the store began reading its own mailbox on December 7, that import has still filed 3 new requests
and 1 reply. The reply support was looking at is that one.

Now, when a conversation opens, the desk asks the store which files came with its mailbox emails whose text
names none, and shows them as the same links ("Files the customer sent:").

- `GET /api/admin/request-attachment?list=1&request=…` (up to 5 requests: the open one and the same customer's
  others shown with it). Staff with `requests:write` only, the same door as opening a file. The answer names
  the files by desk message.
- The store finds the mailbox emails itself, from the request (`data.mailbox.messageIds`) and its incoming desk
  messages (`provider_message_id`). Nothing in the link chooses an email. It reads each one from the store
  mailbox with the existing read-only key (GET only), at most 8 emails per ask. Nothing is copied, stored or
  changed: no migration, and the emails on the desk are not rewritten.
- An email whose text already carries the note is not read again. Outgoing messages are never listed.
- If the mailbox cannot be reached, or an email is gone, the desk shows what it showed before. One failed email
  costs only its own links.
- The desk asks once per opened conversation, and again when a new customer email joins it.
- Opening a file is unchanged from v1 (same address, same checks, same file types).

Files: lib/request-attachments.ts (listRequestFiles), app/api/admin/request-attachment/route.ts,
components/store/request-inbox.tsx (onListFiles), components/store/admin.tsx. Tests:
tests/request-attachments-v1.cjs, tests/request-desk-v1.cjs.

## Verification

- `npm run check:release`: TypeScript and 184 isolated suites pass. `BIOMOD_DEPLOY=true npm run build` passes.
- New cases in the two suites, with a stand-in mailbox: one key exchange and one read per email without a note;
  emails with a note, outgoing messages and messages that are not mailbox emails are not read; 400 for a bad
  request id; 503 when the store has no mailbox key; a missing or failing email costs only its own links; the
  cap of 8 holds; the desk draws each link with the right request, message, name and position, asks once per
  conversation and again on a new email, and is unchanged when listing fails. Each suite was also run against a
  deliberately broken version and failed.
- Live: commit `2716b87` was deployed by Workers Builds as version `e42b41a7-9c90-485b-b1c3-e4c515097ebc`
  (December 12, 02:24 UTC); the GitHub release check passed. Read-only checks after it: the list address answers
  403 "Customer request access required." when signed out, as the file address does; the home page, `/shop`
  and `/api/store/state` answer 200; `/admin` goes to sign-in; the desk script now served holds the list call.
- Read-only look at the stored reply support reported: it holds a store mailbox email id and no file note,
  which is the case this change lists. That email carries 4 PDF files in the mailbox.
- Gap: a signed-in look at that conversation on the live desk was not done by the agent (no admin session
  available to it). Support reloads the admin page once to get the new desk.
- Not changed: the second owner computer still imports mailbox email. Emails it files now get their links
  through this change. 25 new requests have arrived through the store's own reader since December 7, which is
  the condition the December 7 record set for turning that import off. Turning it off is the owner's decision.

## Biomod Pro

Carried over: Biomod Pro store release v6 (`docs/biomodpro-store-v6.md` in that repository). Merged with no
clashes, tested (TypeScript and 121 isolated suites, then the built store: 17 passed, 0 failed) and published
on December 11, 2026 as Worker version `19699218-2674-4b5d-9c32-cddeddfd06d9`. Checked live: biomodpro.com
answers the list address as trybiomod.com does (403 "Customer request access required." when signed out),
serves the new desk script, and its shop pages, admin sign-in and store state answer as they did before. That
store has no mailbox key yet, so its desk has no email to list files for; the code is in place for when it does.
