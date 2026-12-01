# Request by email goes to the reply desk; no automatic customer email, Dec 1 2026

## What the owner asked

> "who sent this out? no more ai. bryan has to respond to each order no more ai responding"
> "Yes, turn it off" (the automatic lab-report email)
> "route every question to bryans inbox or back end."

The email in question was the product page's "Request by email" template (`lib/coa-link.ts`), sent by
the website the moment a customer entered an email and the lot on the vial. No person and no AI
wrote it. The customer replied that their bottle reads 20mg while the report sent was for 30mg.

## Now

- "Request by email" never emails the customer. Every request is saved as a reply-desk request
  (`origin: 'coa-link'`) whose staff note states the lot typed, the page it came from, and whether a
  report for that lot is on file and for which product and strength. The customer sees "Thank you.
  Our team will check lot … and email you its COA."
- The new-request staff alert is queued for these requests, as it is for contact-form messages.
- No new private report link is created. Links emailed before this change still open until their
  30-day expiry.
- Runtime, same day (audited setting changes, not source):
  - `settings.reply_ai_v1.paused = true`: no AI reply draft is prepared, automatically or on request.
  - `settings.coa_delivery_v1.notifyTo`: new-request alerts and the overdue digest go to the support
    staff inbox instead of the owner. Staff sends remain blind-copied to the owner.

## Checks

| Check | Result |
| --- | --- |
| `npm run check:release` | Pass: TypeScript and 165 isolated suites |
| `tests/coa-label-lot-v1.cjs` | Updated: matched, unknown and ambiguous lots all save a desk request and call the mail provider zero times for the customer; an earlier link still serves the verified original |
| `npm run build` then `tests/coa-link-worker-v1.mjs` | Pass on the built Worker with isolated D1 and an intercepted provider |

## Release

Author: Ash Taha via Claude. Commit, Worker version and live verification are recorded below after deployment.
