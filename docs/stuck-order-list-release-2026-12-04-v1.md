# Stuck-order list keeps unfinished orders: 2026-12-04

Author: Claude (working for the owner, in the owner's session). Owner instruction, Dec 4 2026:
*"we cant have peoples orders falling through cracks."*

One release, commit `5570441` (live).

## What was wrong

The daily stuck-order list (9 AM Pacific, to the owner and the shipping team) looked only at orders
placed, or labelled, in the last sixty days. The window exists to retire a parcel the carrier lost
track of. It also retired the store's own unfinished work: an order that was paid and never had
postage bought, or an order on hold, left the list for good on its sixty-first day while still
unshipped. On Dec 4 one held order from early October was four days from leaving the list. No order
had left it yet: on the live database no open order was older than the window.

## What changed

- `lib/parcel-alerts.ts`: the sixty-day window now retires only parcels. A paid or labeling order
  with no postage bought, and any open order on hold, stay on the list however old they are, until
  someone ships, refunds, clears or archives them. Test and archived orders stay out at any age. An
  old order marked shipped by hand, with no parcel and no hold, is not brought back.
- Nothing else about the list changed: the four-day rule, the wording of each line, who receives it,
  and the once-a-day limit are as before.

## Files

- `lib/parcel-alerts.ts`
- `tests/shipping-protection-v1.cjs`
- `docs/stuck-order-list-release-2026-12-04-v1.md` (this record, added by the commit after `5570441`)

## Tests run

- `node tests/shipping-protection-v1.cjs`: pass. New cases: a paid order with no postage and an
  order on hold, both about seventy days old, are listed, longest wait first. A seventy-day-old
  parcel, a test order, an archived order and a hand-shipped order are not. The list grows by exactly
  those two. Run against the previous rule, the same test fails with "a paid order with no postage
  never ages out of the list".
- `npm run check:release`: "Release checks passed: TypeScript and 175 isolated suites", finished
  23:27:07 UTC.

## Runtime settings (nonsecret)

None. No setting, secret or database row was changed for this release.

## Deployment and observed result

All times UTC, Dec 4 2026.

- **Source.** `5570441` pushed to shared `main` at 23:27:39 as a fast-forward from `10c1ede`.
- **Checks.** GitHub `release-check` success at 23:30:30. Cloudflare recorded the Worker deployment at
  23:33:32 and Workers Builds reported success at 23:33:37. Home page 200 at 23:33:41.
- **Live data, read only.** The new selection was run against the live database at 23:26 and again
  after the deployment at 23:33:56. Both times it returned the same six open orders the previous
  selection returned: four waiting on the store (three paid with no postage, one of them on hold, and
  one held order from early October) and two in transit. So the next list names the same orders it
  would have named. The four that wait on the store are now kept with no age limit.
- **Not yet observed.** The first digest sent by this revision is the 9 AM Pacific run on Dec 5.

## Outstanding gaps

- No digest has been sent by this revision yet.
- The Changes page was not opened: this work has no administrator session. The change-history import
  was run after the release and its rows were read from the database instead at 23:35: source
  revision 23:27:36, release check 23:30:30, Worker deployment 23:33:32, build check 23:33:37.
- An old order marked shipped by hand, with no parcel, no hold and never marked delivered, still
  leaves the list after sixty days. None exists today.
- The earlier record commit `10c1ede` (documentation only) built at 23:20:41 with `release-check`
  success at 23:19:49 and the home page at 200. It is noted here because no later record names it.
