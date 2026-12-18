# Rewards program v2

Owner request, December 16, 2026: start the rewards launch with 5% back in points, an email to everybody that he reads before it is sent, and an account where customers see past purchases, where each one is, and its tracking number.

v1 was built on October 12, 2026 on a branch and never installed. v2 is that program rebuilt on the current checkout. v1's branch is not used.

Status: the code is installed with the program **off**. Nothing changes for customers until an owner switches it on in Admin > Settings > Programs. The launch email is sent only by an owner, from Admin > Rewards.

## How it works for customers

| Step | Rule (owner approved, Dec 16 2026) | Setting in Admin > Rewards |
| --- | --- | --- |
| Earn | 1 point per $1 paid for products, after pack, sale, promo, points and recovery discounts. Shipping and tax earn nothing. | Points earned per $1 of products |
| Wait | Points are usable 14 days after payment is confirmed. | Days before points are usable |
| Use | 20 points = $1 off. Whole dollars only. | Points for $1 off |
| Minimum | At least 100 points per order. | Minimum points per order |
| Cap | Points cover at most 30% of the products total. | Max share of products (%) |

That is 5% back. Points come off last, after pack savings and promo codes. Free shipping is decided on the products total before points. Tax is charged on the total after points.

- **Checkout:** a signed-in customer with enough points sees "Use my points". The server sizes the credit, never the browser. The summary shows the points used and the points the order will earn.
- **My Account > Rewards:** usable points and their dollar value, points on the way and the day they unlock, the rules, and the history.
- **My Account > Orders:** every order with its items, status (Processing, Preparing shipment, Shipped, Delivered), the carrier's last word, and the tracking number as a link to the carrier's page. Points used on an order show on it.
- **Sign-up page:** says members earn points and that orders, delivery status and tracking are in the account.
- **Guests and past purchases (Dec 17 2026):** a guest checkout earns nothing at payment. When a customer signs in or opens the account, every paid order in it that has not earned yet earns its points, held 14 days from its payment day: orders from before the program started and guest orders that joined the account with the same verified email.
- **Wholesale buyers:** emails listed in Admin > Rewards > Wholesale buyers earn nothing on any order and are left off the launch email.

## Integrity

- The ledger (`rewards` table) is append-only (migration 0040 already blocks edits and deletes). 0049 adds `kind` (`adjust`, `earn`, `redeem`, `return`), `order_id` and `available_at`. A balance is the sum of entries whose `available_at` has passed. Entries made before 0049 are `adjust` and usable at once.
- Spending is written in the same batch that creates the order and reserves stock. A guard rolls the whole checkout back if the usable balance would go below zero, so two checkouts cannot spend the same points. A balance that changed after the delivery quote changes the quote fingerprint, and the customer recalculates.
- Earning is written in the same batch that marks the order paid, only at the saved total. One `earn`, one `redeem` and one `return` per order (unique index), so webhook and reconcile retries are harmless. Internal test orders earn nothing. Nothing is earned while the program is off.
- Points held by an unpaid checkout go back by themselves in the batch that cancels it (`releaseUnpaidOrder`: the customer's next checkout, the five-minute expiry job, or staff Cancel unpaid order). A paid order never gets them back.
- Refunds: earned points stay until staff remove them with an adjustment in Admin > Rewards. Points do not expire.

## Admin > Rewards

- Whether the program is on, usable and pending totals, how many customers have points.
- The rules form, with a live "a $100 order earns" line. Saves are recorded on the Changes page.
- The launch email (below).
- Points held by unpaid orders.
- The customer ledger and adjustments (unchanged from before).

## Launch email

`lib/announcements.ts`. The email is built from the live rules, so it cannot promise other numbers.

- **Who gets it:** every address with a paid order, every account holder, and every email sign-up. Never an address that unsubscribed from any store mailing (announcement, sale emails, or the unpaid-checkout email), and never a test order. Each person gets it once.
- **Read it first:** Admin > Rewards shows the exact email and the number of people. "Send a test to me" sends one copy to the signed-in staff member, marked [Test].
- **Sending:** only an owner can press Send, after ticking that they read it, and only while the program is on. The five-minute job then sends about 20 every five minutes. Stop sending halts the rest.
- **Unsubscribe:** a link in every email and a one-click header. `/api/announcements/unsubscribe`. An unsubscribed address is in `mail_optouts` and is never mailed again.
- Tables (0050): `announcement_sends` (one row per campaign and address) and `mail_optouts`.

## Switching on

1. Admin > Settings > Programs > Enable rewards. The switch-on time is saved (`rewardsSince`).
2. Admin > Rewards > Launch email: read it, send yourself a test, then Send.

## Files

`lib/rewards-rules.ts`, `lib/rewards.ts`, `lib/announcements.ts`, `lib/checkout.ts`, `lib/checkout-expiry.ts`, `lib/commerce.ts`, `lib/catalog-visibility.ts`, `lib/order-summary.ts`, `lib/store-api/{state-read,account-read,auth-write,checkout-write,admin-settings}.ts`, `app/api/admin/rewards/route.ts`, `app/api/announcements/unsubscribe/route.ts`, `components/store/{account,admin-rewards,provider}.tsx`, `worker.ts`, `db/schema.ts`, `drizzle/0049_rewards_program.sql`, `drizzle/0050_announcements.sql`, `tests/rewards-program-v2.cjs`, `tests/announcements-v1.cjs`.

## Not included

Expiry of points, automatic removal of points after a refund, sign-up or referral bonuses, and emails about a customer's own balance.
