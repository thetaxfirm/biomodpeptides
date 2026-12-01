# Support can fix a stuck request; managers can send, Dec 1 2026

## What the owner asked

> "you have to give bryan more options to fix things" / "give bryan full access to fix things"

Support was stopped on a COA reply: the request recorded the lot the customer typed (a 30mg lot), the
customer then wrote that the bottle says 20mg, and the desk refused every report except the one for
the recorded lot. Support had no way to change the recorded lot, so the reply could not go out.

## Now

- **Correct the vial lot on a request.** The COA area of a desk reply shows "Lot on the customer's
  vial" with Change lot / Add lot, and, when a chosen report is for another lot, a one-click
  "The customer's vial is <product>, lot <lot>. Correct the request". Owner, manager and support may
  use it (`admin-request-lot`, permission `requests:write`; `lib/request-cases.ts` `setRequestVialLot`).
- The report rule is unchanged: a report is attached only for the lot recorded on the request. What
  changed is that staff can correct that record. Each change is validated as a lot, refused if the
  request changed meanwhile or a reply is sending, written to the request (`labelLotChanges`: from, to,
  who, when), shown in the desk Activity, and recorded in the shared Changes history
  (`request.vial_lot`). Correcting a lot emails nobody.
- The lot-mismatch message now says how to fix it.
- **Managers can send desk replies** (`requests:send`), blind-copied to the owner like support sends.
  Before this, moving a person from Support to Manager took their Send button away.
- Still owner-only: staff access, partner terms and invitations, payment approve/decline, releasing a
  product review hold, built-in promo terms, clearing an owner-review case.

## Checks

| Check | Result |
| --- | --- |
| `npm run check:release` | Pass: TypeScript and 167 isolated suites |
| `tests/request-vial-lot-v1.cjs` (new) | Roles, malformed lot, stale screen, deleted request, sending reply; after the correction the right report attaches and sends, any other lot is still refused; history and Activity entries; the desk control's rendered states |
| `tests/staff-access-v1.cjs`, `tests/request-replies-v1.cjs` | Updated: managers send; a role without the permission still cannot |

## Release

- Author: Ash Taha via Claude. Source commit d5062ed on main, pushed 2026-12-01 16:38 UTC. GitHub
  "Website consistency" check: success. Worker `biomod-peptides` version 5e34ba2b at 100%, created
  16:44 UTC.
- Live, read-only: home page 200; `/api/store/admin-request-lot` refuses a request without a staff
  session (403). No request was changed on the live site as a test.
- Runtime, same day (audited change, not source): the support staff member's role was changed from
  Support to Manager at the owner's request, after the Worker above was live so the Send button
  carried over. Recorded in `staff_audit` and in the Changes history (`staff.role`, Role
  support -> manager). An owner can change it back in Admin > Team.

## Gaps

- The desk control was verified by an isolated render and the built release gate, not by a signed-in
  browser session on the live admin.
