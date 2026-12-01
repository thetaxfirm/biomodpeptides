# Email sent to the store mailbox becomes a reply-desk request, Dec 1 2026

## What the owner asked

> "route every question to bryans inbox or back end."
> "Yes, build it" (every email to contact@ opens a request in the desk)

Before this, a customer who wrote straight to contact@trybiomod.com, or replied to an automatic store
email, was seen only in the connected mailbox. The bridge imported follow-ups for conversations the
desk already held; it never opened a request from mailbox mail.

## Now

- New bridge action `mailbox_inquiries` (`lib/request-mailbox.ts`, dispatched in
  `lib/request-replies.ts`). The mailbox bridge hands the desk each new customer email in the store
  mailbox. The desk saves one request (`origin: 'mailbox'`) holding the customer's own words, with
  the quoted earlier email left out, and queues the staff alert.
- The customer is emailed nothing, and no draft is written (AI drafting is off).
- One email is imported once (request id derived from the mailbox message). A second email in the
  same conversation joins the request that is still waiting; after that request is answered, a
  later email opens a new one. A conversation the desk already holds stays with the follow-up import.
- Supplier pitches are filed as spam and alert nobody. Our own addresses, mail older than 14 days and
  quoted-only mail are skipped. Another mailbox or malformed input is refused.
- The bridge side skips receipts, bounces and other automated senders, mail outside the inbox, and
  threads linked to a desk reply. It starts at Dec 1 2026 05:30 UTC; earlier mail is not swept in.
  The one customer email from before that moment was entered in the desk by hand.

## Checks

| Check | Result |
| --- | --- |
| `npm run check:release` | Pass: TypeScript and 166 isolated suites, including new `tests/request-mailbox-v1.cjs` |
| Bridge side | Its own suites pass (mailbox reader, hand-off, retry after a refusal, no send, no draft) |

## Release

- Author: Ash Taha via Claude. Source commit 4619f41 on main. GitHub "Website consistency" check:
  success. Worker `biomod-peptides` version b021a408 at 100%.
- Live: the bridge endpoint accepts `mailbox_inquiries` with an empty list (200, nothing saved).
- Not yet seen live: a real customer email arriving after the start time. None had arrived when
  this was written, so the first real import is still to be observed.
