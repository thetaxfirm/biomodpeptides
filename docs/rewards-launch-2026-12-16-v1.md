# Rewards launch release, December 16, 2026 (v1)

Owner request, December 16, 2026: start the rewards launch on trybiomod.com with 5% back in points; an email to everybody that he reads before it is sent; and an account where customers see past purchases, where each one is, and the tracking number. He approved the 5% back rules the same day.

**It is published switched off.** No customer sees points, nothing is earned, and no email is sent until the owner switches the program on and presses Send himself.

## What changed

- **Points.** Earned when payment is confirmed, used at checkout, returned by themselves when an unpaid checkout is cancelled. Rules and safeguards: `docs/rewards-program-v2.md`.
- **My Account > Orders.** The tracking number is now a link to the carrier's page, with the day the carrier was last checked. Status and tracking number were already shown. Points used on an order show on it.
- **My Account > Rewards and Overview.** Usable points, their dollar value, points on the way, the rules, history.
- **Sign-up page.** While the program is on, says what members earn and that orders, delivery status and tracking are in the account.
- **Admin > Rewards.** Program status and totals, rules form, points held by unpaid orders, and the launch email: exact preview, number of people, Send a test to me, owner-only Send, Stop sending.
- **Launch email sender.** One email per person, about 20 every five minutes, unsubscribe link and one-click header, never to an unsubscribed or test address.
- **Database.** `0049_rewards_program.sql` adds three columns and one index to `rewards`. `0050_announcements.sql` adds `announcement_sends` and `mail_optouts`. Both only add; no order, setting or balance is changed.

## Checks

- `npm run check:release`: TypeScript and 191 isolated suites passed. New: `tests/rewards-program-v2.cjs`, `tests/announcements-v1.cjs`. Extended: `tests/account-load-recovery-v1.cjs` (tracking link, status, points on the real account screen), `tests/change-history-system-v1.cjs` (the sender is the eleventh scheduled job).
- `BIOMOD_DEPLOY=true npm run build`: completed.
- Tests use an in-memory database and stub payment, sign-in and mail providers. No customer was mailed and no live order, payment or balance was touched.

## Live result

Commit `1f5d233`, Workers Builds success. Read live, look-only, after it published:

- Migrations 0049 and 0050 applied; `rewards` has the three new columns.
- `rewardsEnabled` is off; 0 reward entries; 0 emails queued or sent.
- `/`, `/login`, `/register`, `/account/orders`, `/api/store/state` and the unsubscribe page answer 200. Store state carries the approved rules and no balance.
- Admin > Rewards refuses a signed-out caller (403).
- The launch email would reach 106 people today: 42 paying customers plus account holders and email sign-ups. None has unsubscribed.

Not checked live: the signed-in account and admin screens, which need a customer's or the owner's own sign-in. They are covered by the isolated suites above.

## Rollback

Switch Enable rewards off: points stop being earned or used at once, and approved mail waits. To remove the code, restore the previous revision through the normal deployment; keep the added columns and tables, which older code ignores.

## Waiting on the owner

1. Read the launch email (Admin > Rewards, or the picture sent to him).
2. Switch on Enable rewards.
3. Press Send.

## Biomod Pro

Carried over: the same points program, account screens, admin Rewards section and launch email sender are in the Biomod Pro store, switched off, with its own name, address and sender. No email was or will be sent to Biomod Pro customers from this release; its checkout is still closed. Record: `docs/biomodpro-store-v15.md` in the Biomod Pro store (commit `2b713bc`, Worker version `8d1313ca-9ef5-4e11-bc8e-38d65fb640ef`). Biomod Pro has no customer account pages on its domain yet, so rewards cannot be switched on there until it does.

## Launch email v2 (Dec 16 2026, later)

Owner: "make the email badass, don't send before showing me". The email was redesigned in the store's plum and gold: the home page picture on top (`public/brand/biomod-research-by-design-plum-v40.jpg`, a JPEG copy because mail apps do not show WebP), the percent as the headline, three figures, one gold button. Same rules and same facts as v1, plus the line that points cover up to 30% of the products in an order. Subject: "BIOMOD Rewards is live: 5% back in points". Not sent; the program is still off.

## Past purchases earn points; wholesale buyers do not (Dec 17 2026)

Owner: past buyers get "just the 5% for past sales", "not people who buy wholesale", "login to get your benefits".

- **Past purchases.** While the program is on, every paid order in an account that has not earned yet earns its points when the customer signs in or opens the account (`earnPastOrders` in `lib/rewards.ts`). That covers orders from before the program started and guest orders that join the account when the email is confirmed. The holding period runs from the payment day, so older orders are usable at once. One earn per order; test and cancelled orders never earn.
- **Wholesale buyers.** The store has no wholesale marker. Admin > Rewards > Wholesale buyers holds a list of emails (setting `rewards_no_points`). An order placed with a listed email earns nothing, past or new, and listed people are left off the launch email. The list is empty until the owner names them.
- **Email v3.** Button is now "Log in to my account"; the closing line is "Bought from us before? Your past orders earn points too. Log in and they are waiting." The sign-up page says the same while the program is on.
- Size on Dec 17, look-only: 53 paid orders, $13,836 of products, so at most 13,836 points ($691 of credit) if every past buyer logs in and nobody is listed as wholesale.
- Not sent; the program is still off.
