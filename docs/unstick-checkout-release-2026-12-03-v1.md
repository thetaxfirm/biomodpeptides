# Unstick checkout and manager access release — 2026-12-03

## What was wrong

A customer started an order, the card attempt was declined, and the order sat as `awaiting_payment`
for ten days. Three things then refused it at once:

- **Checkout** (`lib/checkout.ts`) refused every new order with *"You already have an unresolved
  checkout"*, because the earlier order could not be released.
- **The pay page** (`lib/store-api/checkout-read.ts`) refused to reopen an order older than seven
  days and called it *"Payment unavailable … requires review"*, a dead end with no way forward.
- **The five-minute sweep** (`lib/checkout-expiry.ts`) kept skipping it (health: due 2, released 0,
  kept 2). It released only on "no payment found". When every Authorize.net attempt was declined,
  `reconcileAnetTransactions` answers `state: 'failed'`, which never counted, so the order could
  never be released. Staff had no cancel control either.

Separately, the owner asked that the manager be able to run the store when the owner is away.

## What changed

### A. Unpaid checkout dead end

- `reconcileAnetTransactions` now sets `onlyUnsuccessfulAttempts: true` on a `failed` verdict only
  when every attempt on the invoice is `declined`, `voided`, `expired` or `failedReview`, and nothing
  is captured, pending, held or unclear. Error statuses (`generalError`, `communicationError`,
  `settlementError`, `couldNotVoid`) leave the flag off, because a person has to confirm the money.
- `releaseUnpaidOrder` releases on that flag as well as on the existing "no payment found", and
  records `releasedReason: 'unpaid_checkout_failed_attempts'` (the existing case keeps
  `unpaid_checkout_expired`). The rule is still decided by the provider, never by a clock alone.
  The Chase adapter never sets the flag: its `failed` comes from notifications only and cannot rule
  out a later success, so Chase orders are unchanged.
- Checkout calls the same function, so a customer with a declined order can now start a new one.
  An order held for `review` still blocks (a person owns it), but the message now gives the order
  number and asks the customer to contact us instead of pointing at a button that cannot help.
- Pay page: an order released as unpaid, or older than seven days where Authorize.net confirms no
  money (no attempt, or only declined/voided/expired attempts), now shows *"This order has expired.
  This order was not paid, so it has expired. Nothing was charged."* with **Start a new order**
  (cart) and **View my orders**. Environment mismatch, unavailable products, payments under review
  and error-status attempts keep the stricter review message.
- Staff action **Cancel unpaid order** (`admin-order-cancel-unpaid`) in the order panel for orders in
  `creating`, `awaiting_payment` or `pending`, with a confirm step. It runs the same provider-verified
  `releaseUnpaidOrder` through the audited database as the staff member. If Authorize.net shows a
  payment, a held payment, details needing review, or an error-status attempt, nothing is cancelled
  and the reply says why and to press **Check payment status**. Permission: `orders:reconcile`
  (owner, manager, support; fulfillment also holds it).

### B. Manager can run the store

New permission `store:decide`, held by owner and manager only. Opened to managers:

- Approve or decline a payment held by Authorize.net fraud review (`admin-payment-hold`, UI in the
  order panel). Change history already records the acting staff member.
- Clear an owner-review flag on a desk case, and send on a case that has one (approval recorded
  under that person).
- Remove old unsent drafts.
- Release a product review hold (the audited product write records who did it).
- Mark an order as an internal test (`/api/admin/order-test`).

Ordinary promo codes were already open to managers (`store:write`); built-in promo terms stay
owner-only. Team management, the whole partner/affiliate programme and the Restaurants tab are
unchanged and owner-only. UI wording changed from "owner" to "owner or manager" where a manager can
now act.

## Tests run

- `npm run check:release`: *Release checks passed: TypeScript and 171 isolated suites.*
- New `tests/unpaid-checkout-failed-release-v1.cjs` (added to the release gate).
- Updated role assertions in `staff-access-v1`, `payment-check-v1`, `store-api-dispatch-v1`,
  `order-internal-test-v1`, `request-cases-v1`, `request-replies-v1`, `request-desk-v1`,
  `product-batch-admin-v1`, `admin-products-ui-v1`.
- `BIOMOD_DEPLOY=true npm run build`: build complete.
- `tests/checkout-expiry-worker-v1.mjs` against the built Worker: pass.
- `tests/product-batch-worker-v1.mjs` (not in the gate) fails identically with and without this
  change, on a lot value in current catalog data; unrelated.

## Not changed, follow-ups

- `reconcile()` still moves an order to `review` when the customer presses Check payment after a
  decline. Such orders stay with a person and are not released by the sweep or the staff button.
- The sweep reads the oldest three due orders each run. Orders it keeps forever (another payment
  environment, an archived product, an error-status attempt) stay at the head of that queue and can
  starve newer ones once three exist.

Live deployment and verification are pending the owner's review.
