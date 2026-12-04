# Refer to Dr. Ash Taha: release 2026-12-03 v1

Owner request, Dec 3 2026. A manager introduced a private-label lead to the owner by writing an ordinary desk
reply. The customer received it, but the owner was only blind-copied, so no introduction arrived that he could
answer. He asked for one button that refers a customer to him with the manager copied.

## What changed

- Reply desk (Admin > Requests): a **Refer to Dr. Ash Taha** button beside Archive on every request that has a
  customer email. It shows the exact email first, with one optional extra line, then **Send introduction**.
- The email goes to the customer from BIOMOD <contact@trybiomod.com>. Copied: the owner and the staff member who
  pressed the button. Reply-to is both of them. Wording is fixed: introduces Dr. Ash Taha, one of our founders,
  who will work out an arrangement with the customer directly. The customer's own message is not quoted.
- One introduction per request. The request records it (`data.referral`), shows it in the conversation and in
  Activity, writes a `request.referral` change event, and moves an open request to Archive.
- Permission: `requests:send` (owner, manager, support). Fulfillment and Catalog cannot use it.
- Owner address: `ash@biomodcompounds.com`; `settings.owner_referral_v1.email` overrides it without a release.
- Sent through the store's mail provider directly, so it does not wait on the Jarvis reply bridge. A lost
  provider answer stays locked as unconfirmed rather than risking a second email.

## Files

`lib/owner-referral.ts`, `lib/request-referral.ts`, `lib/store-api/admin-requests.ts`,
`lib/store-api/admin-write.ts`, `components/store/admin.tsx`, `components/store/request-inbox.tsx`,
`components/store/request-inbox.module.css`, `tests/request-referral-v1.cjs` (added to the release gate),
import stubs in three existing desk tests.

## Verification

- `npm run check:release`: TypeScript and 170 isolated suites passed. Production build passed.
- `tests/request-referral-v1.cjs`: recipients, copies, wording, one-per-request, setting override, provider
  rejection, lost acknowledgement, refused states, permission wiring. Mocked provider; no real email.
- Gap: the button was not clicked in the live admin by the agent (admin sign-in is the staff member's own).
  No database migration. No customer-facing page changed.
