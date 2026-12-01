# Business inquiries alert the owner; everything else alerts support, Dec 1 2026

## What the owner asked

> "busines things go to me like ben, eveyrthign else go go bruan."
> "keep ai off. no more automatic resposnses. bryan see evrtything"

## Now

- New optional alert setting `businessTo` in `coa_delivery_v1` (Admin > Requests > Email controls,
  "Business inquiries email"). The new-request staff alert for a business inquiry or a partner
  application goes to that address; every other alert goes to the notification address as before.
  One alert per request. With no business address saved, nothing changes.
- A business inquiry is recognised by keyword rules only (`looksLikeBusinessText` in
  `lib/request-issues.ts`: wholesale, partnership, distributor, private label, reseller, med spa and
  similar). No AI is involved. A supplier pitch is not a business inquiry.
- Support sees every request in the desk regardless of where the alert went. Nothing here emails a
  customer.
- Unchanged and still off: AI reply drafting (`reply_ai_v1.paused`), the website's automatic COA
  email, the daily overdue digest.

## Checks

| Check | Result |
| --- | --- |
| `npm run check:release` | Pass: TypeScript and 167 isolated suites |
| `tests/request-alerts-v1.cjs` | Added: business and partner alerts go to the business address, customer requests and supplier pitches to the notification address; a settings save that omits the business address keeps it; blank clears it; the customer's message is never in an alert |
| `tests/admin-read-recovery-v1.cjs` | Updated for the new settings field |
