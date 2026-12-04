# Reply desk sends its own mail release — 2026-12-04

Author: Claude (working for the owner, in the owner's session). Owner instruction, Dec 4 2026:
*"we cant have peoples orders falling through cracks."* and *"the website and emails ... need to
work on his own account ... I dont need to have my computer attached with my mac being on."*

Two releases, same day. Release 1 is commit `1ed702f` (live). Release 2 is the commit that adds
this file.

## What was wrong

1. **Customer emails missed the desk.** A customer wrote twice with a corrected address after a
   parcel came back. Neither email reached the desk. The mailbox import skipped any conversation the
   desk already held, and only the computer that had sent the answer could import a reply to it.
2. **The stuck-parcel list reached one inbox.** The daily list of orders that have not moved went to
   the owner only, while a returning parcel sat for two weeks.
3. **A staff reply needed one particular computer.** The desk queued a reply; a computer's bridge
   prepared it and sent it through the mailbox. With that computer asleep, a reply the manager had
   pressed Send on sat in "Queued" and nothing told the customer anything.
4. **Replies were signed with a standing name**, not the name of the person who answers.

## What changed

### A. Release 1, commit `1ed702f` (live)

- `lib/request-mailbox.ts`: an email in a conversation the desk already holds is added to that
  conversation and an answered request reopens, with the same state rules as the follow-up import.
  One email is one row whichever path stores it first. Staff and owner mail inside a desk
  conversation is left out. Anyone else gets a request of their own.
- `lib/parcel-alerts.ts`: active managers and fulfillment staff are added to the owner's list for
  the daily stuck-parcel digest.
- Tests: `tests/request-mailbox-v1.cjs`, `tests/shipping-protection-v1.cjs`.

### B. Release 2: the store sends staff replies itself

**The switch.** D1 `settings.reply_delivery_v1` = `{"mode":"store"}` turns it on. Missing or
unreadable means the computer bridge, exactly as before. The code deploys inert.

**The path** (`lib/request-delivery.ts`, new; helpers in `lib/request-replies.ts`). While the switch
is on:

- A computer's bridge claim skips staff replies. It still prepares AI drafts (AI drafting stays
  paused by the owner; nothing here changes that).
- The store claims one named staff reply, completes it with a ready id that starts `store-`, and for
  a reply a person pressed Send on, validates it, calls the mail provider once, and records the
  receipt. Every step goes through the same `claim`, `complete`, `validate` and `sent` safeguards
  the bridge uses. Nothing in the new file decides whether a reply may go, and it never writes one.
- A saved draft becomes ready and is never sent.
- It runs right after the staff action (`admin-request-reply`, `admin-win-back`) and again on the
  five-minute schedule (`worker.ts`) as a safety net. The schedule only touches staff replies the
  store itself prepared, or staff replies still waiting to be prepared. It never touches a reply a
  computer prepared or locked. Five per run. It does not throw.
- Change history records these steps as **Store reply sender** (system).

**The email.** From `<name> | BioMod Customer Care <contact@trybiomod.com>`, reply-to the same
mailbox, the reply, then the customer's original message quoted (not for order conversations), then
the desk signature. A matched lab report is attached only after its hash is checked again against
the one saved at approval. A reply sent by a staff member is blind-copied to the owner (existing
rule, `settings.reply_staff_send_v1.bcc`). The provider call carries one idempotency key per reply
revision (`desk-reply-<id>-r<revision>`), so a repeat cannot produce a second email.

**Outcomes.**

| What happened | Result on the desk |
| --- | --- |
| Provider accepted | `sent`, request resolved, outgoing message recorded |
| No answer, unreadable answer, 408, 429, 5xx, a concurrent-key 409, or a 200 with no usable id | stays `sending`; the schedule repeats the identical email under the same key after two minutes |
| A repeat is refused, the key's payload no longer matches, the lock is 23 hours old, or the message can no longer be rebuilt exactly | back to staff, reason `store_send_unknown` (check before sending again) |
| First try refused with a plain 4xx | back to staff, reason `store_send_refused` (nothing went out) |
| Mail key missing on a first try | approval withdrawn, reason `store_mail_unavailable` |
| A safeguard refuses (address changed, report changed, request closed) | approval withdrawn, the safeguard's own sentence shown |

**The name** (`lib/customer-mail.ts`). `settings.customer_care_v1` = `{"name":"..."}` holds the name
customers see. Letters, spaces, periods, apostrophes and hyphens only, 2 to 40 characters. An unset
or unusable value keeps the standing default, so mail is never unsigned. An owner or manager changes
it on the desk (**Change name**, beside "Reply as ..."), through `admin-reply-rule` with `careName`.
The control shows only while the store sends replies, because a computer signs with its own setting.

**A customer's answer** (`lib/request-mailbox.ts`). A reply the store sent never passed through a
mailbox, so the customer's answer arrives as a conversation no computer has seen. The import now
attaches it to that customer's most recent conversation the store answered under the same subject
(reply and forward marks ignored, 30 days, only replies with a `store-` ready id). No match: it
becomes a request of its own, as before. Nothing is dropped.

**The desk screen** (`components/store/request-inbox.tsx`, `components/store/admin.tsx`). While the
store sends: the saved name on "Reply as ...", "Queued. The store sends it within five minutes" in
place of the wake-your-computer wording, one notice when new customer email has stopped arriving,
and plain sentences for the three new reasons. With the switch off every word is as it was.

**Forwarded cases** (`lib/request-forward.ts`): "automatically after the reply was sent" also covers
the store's sender.

## Files

`lib/request-delivery.ts` (new), `lib/request-replies.ts`, `lib/customer-mail.ts`,
`lib/request-mailbox.ts`, `lib/request-forward.ts`, `lib/store-api/admin-requests.ts`, `worker.ts`,
`components/store/request-inbox.tsx`, `components/store/admin.tsx`,
`tests/request-delivery-v1.cjs` and `tests/reply-care-name-route-v1.cjs` (new, both added to the
release gate), `tests/change-history-system-v1.cjs` (knows the ninth scheduled job),
`tests/coa-routes-v1.cjs` (the staff reply action with the switch off and on),
`scripts/release-check.mjs`.

## Tests run

- `npm run check:release`: TypeScript and every isolated suite (result line recorded under
  "Deployment and observed result").
- New `tests/request-delivery-v1.cjs`: in-memory database, a recorded stand-in for the provider, no
  network, no real addresses. It covers: switch off is inert; the bridge skips staff replies and the
  store never takes an AI draft; a draft is never sent; one call with the exact payload and key; the
  owner copy; the saved name; one and two attached reports and a tampered report; every outcome in
  the table above; a reply a computer prepared or locked is left alone; the schedule's limits; name
  validation; subject matching; a customer's answer rejoining and reopening its conversation, stored
  once, with other senders, other subjects and earlier emails becoming requests of their own.
- New `tests/reply-care-name-route-v1.cjs`: the real `admin-reply-rule` route. An owner or manager
  changes the name through one audited setting write. Support staff, other roles, customers and
  other origins cannot. Names that could alter a mail header or the markup are refused and the saved
  name stays. An ordinary drafting rule saves as before.
- `tests/coa-routes-v1.cjs`: with the switch off the staff reply action never calls the sender; with
  it on, the saved reply is handed to the sender once, and a sender failure does not fail the action.

## Runtime settings (nonsecret)

Written directly to the live database after the deploy, so they carry no staff actor and none is
invented here:

- `reply_delivery_v1` = `{"mode":"store"}`
- `customer_care_v1` = `{"name":"<the manager's first name>"}`

To go back to the computer bridge, delete `reply_delivery_v1`. Replies already sent are unaffected.

## Deployment and observed result

All times UTC, Dec 4 2026.

- **Source.** Commit `974c08a` on shared `main`, 20:56:47.
- **Gate.** `npm run check:release` before the push: "Release checks passed: TypeScript and 174
  isolated suites." GitHub `release-check` on the commit: success, 21:00:26.
- **Deployment.** Workers Builds success, 21:01:26. The provider lists the deployment created
  21:01:22, serving all traffic.
- **Live checks, 21:03.** Home page 200. The administration page sends a signed-out visitor to the
  sign-in page (307). The bridge route refuses a call with no key (401).
- **Before the switch.** No staff reply was queued, being prepared, or approved and waiting.
- **The switch.** `customer_care_v1` written 21:05:19, then `reply_delivery_v1` 21:05:30, both read
  back. `reply_ai_v1` still paused. These are direct database writes: change history shows both as
  an unattributed database change, and no actor is invented.
- **First scheduled run with the switch on, 21:05:39.** It ran on the new version and completed. No
  reply was waiting, so nothing was sent. A computer's bridge was still checking in (21:05:34).
- **Change history.** `node scripts/change-history-import-v1.mjs --remote` ran at 21:07. The source
  commit, both checks, the Worker version and the deployment are in change history (read from the
  database). The Changes page itself was not opened: no administrator session was available. The
  provider audit-log source reports unavailable with the current login.
- **Two replies a computer had left locked in "Sending" were settled the same hour.**
  - One had gone out on Dec 3 (00:26:18) but its receipt never reached the store. The receipt was
    recorded through the bridge's own `sent` action, with the sent email's real identifiers and the
    exact approved text. The store accepted it (200) at 21:11:41.
  - The other had never gone out: nothing in the mailbox's sent mail. One direct write to that
    exact row, 21:12, set it to `needs_review` with reason `send_blocked`, so the desk asks the
    manager to check it and press Send again. Direct write, no actor invented.
  - No reply remains in `sending`.
- **Incoming mail audit, 21:17.** Every email the mailbox received in the previous four days was
  compared with the desk. Each customer email was either on the desk or had been answered directly
  from the mailbox. The rest were supplier solicitations and provider notices.
- **Re-check, 21:17.** Both settings unchanged. No reply queued, approved or sending. No entry yet
  under **Store reply sender**, because no staff reply has been sent since the switch.

Not observed: the desk screen (no administrator session) and a live send. The first live send will
be the manager's next real reply. Its row should end `sent` with a ready id that starts `store-`,
and change history should show its steps under **Store reply sender**.

## Outstanding gaps

- **New customer email still needs a connected computer.** Replies no longer do. The mailbox import
  still runs on a computer. Moving it into the store is the next release and needs the owner's
  decision on how the store may read the mailbox.
- **Bounces are not shown on the desk.** The provider accepting a message is recorded; a later
  bounce is not.
- **A store-sent reply starts a new conversation in the customer's mail app.** It quotes their
  question, but carries no reply headers, because the store never saw the original email's headers.
- **Automatic mail still signs with the standing default name**: checkout reminders, shipping
  notices and lab-report emails. Only desk replies use the saved name.
- The first live send will be the manager's next real reply. No test email was sent and no request
  was invented in the live store.
