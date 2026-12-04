# The store reads its own mailbox release — 2026-12-04

Author: Claude (working for the owner, in the owner's session). Owner instruction, Dec 4 2026:
*"no need for my computer to be on"* and *"we cant have peoples orders falling through cracks."*

This is Release 3 of the same day's work. Releases 1 and 2 are recorded in
`docs/reply-desk-own-mail-release-2026-12-04-v1.md`. Release 3 is the commit that adds this file
(`c4b62f0`) and one small follow-up the same hour (`828d3b6`).

**It deploys switched off.** Nothing reads the mailbox until the owner approves giving the store its
own key to that one mailbox. Until then a connected computer still brings new customer email to the
desk, exactly as before this release.

## What was wrong

After Release 2 a staff reply no longer needs a computer. A new customer email still did: only a
computer's mailbox bridge brought email from the contact mailbox to the reply desk. With that
computer asleep, a customer's email sat in the mailbox and the desk showed nothing. One email on
Dec 3 took about four and a half hours to reach the desk for that reason.

## What changed

### The reader (`lib/mailbox-reader.ts`, new)

Every five minutes (`worker.ts`, the tenth job on the five-minute schedule) the store may read its
own contact mailbox and file what it finds through the two doors a computer's bridge already uses:

- A customer's email goes through `recordMailboxInquiries` (`lib/request-mailbox.ts`): it becomes a
  desk request, or joins the conversation it belongs to, and staff get the usual alert.
- A reply a person sent straight from the mailbox is offered to `recordMailboxReplies`
  (`lib/request-external.ts`), whose own check decides whether it answers a request.

The reader decides nothing about a request's state itself and writes no customer-facing email.
Change history records what it files as **Store mailbox reader** (system).

**It only reads.** The key is used for one token exchange and for GET requests to the mailbox
provider's message list and single-message endpoints. It never sends, labels, moves or deletes mail.
The test asserts this over every call made.

**The switch.** D1 `settings.mailbox_read_v1` = `{"mode":"store","since":<milliseconds>}` turns it
on. Missing, unreadable or any other mode means off: one settings read per run and nothing else.
`since` is the moment it was turned on. Mail received before it is left to whoever read the mailbox
until then, so switching on never sweeps old mail onto the desk. A `since` that has not come yet is
treated as "now".

**What it keeps** (`drizzle/0047_mailbox_reader.sql`, `db/schema.ts`): one row of run state
(`mailbox_reader_state`) and the identifiers of messages it has handled with an outcome word
(`mailbox_reader_seen`). No addresses, no subjects, no message text. Both tables are rewritten every
few minutes, so they stay outside change history on purpose. Rows older than the read window are
pruned.

**How a run goes.**

1. List what arrived since the bookmark, minus six hours of overlap, Spam and Trash included, up to
   ten pages. The list call asks only for mail received after that moment (`after:<seconds>`), the
   same filter the owner's own mail tools already use on this mailbox. Drafts and chat records it
   lists are recognised by their label in step 3.
2. Read what it has not handled yet: at most twelve per run, four at a time, fewest tries first and
   then oldest first.
3. Decide what each email is and file it (table below). Remember its identifier.
4. Move the bookmark only when the whole list was seen and nothing in it is still waiting. An email
   that could not be read is tried again; nothing is skipped.

| The email | What happens |
| --- | --- |
| Received before the switch was turned on | Left alone |
| A draft, or a chat record | Left alone |
| Sent from the mailbox by a person | Offered as an answer to that customer's open requests; the desk's own check decides |
| Sent from the mailbox automatically (an automatic answer) | Left alone; it can never close a request |
| From the store's own addresses or domain | Left alone |
| An automatic answer or a delivery report | Left alone |
| List or marketing mail, or a no-reply sender | Left alone, unless the sender is already a customer |
| In the provider's spam folder, from a stranger | Filed under Spam on the desk, no staff alert |
| In the provider's spam folder, from a customer | Filed as a normal request, or joins the open conversation |
| No readable sender address | Left alone |
| Anything else | Filed as a desk request with the sender's own words |

"Already a customer" means the address has an order, or a request nobody marked spam or deleted.

**What the desk shows for the text.** The sender's own words without the earlier mail quoted under
them. A reply typed below the quote and a forwarded email keep their text. An HTML-only email is
turned into plain lines. An email with no words of its own says so, and files that came with it are
named ("Open the email in the store mailbox to see them"); attachments themselves are not copied.

**Two readers side by side.** Both doors recognise an email the other reader already brought in:
the request identifier is derived from the mailbox and the message identifier, and
`lib/request-mailbox.ts` now also refuses to copy an email into a newer request of the same
conversation when an earlier request already holds it. A computer's bridge and the store's reader
can therefore both run during the changeover and nothing is filed twice.

**When it cannot read.** A refused or missing key, a provider that does not answer and a usage limit
are retried on the next run. The run does not count as a full read, the bookmark does not move, and
a usage limit does not count as a failed try for any email. After thirty minutes without a full read
the owner's alert channel gets one message (no addresses, no key); it is not repeated during the
same outage. A single email the provider will not hand over is retried without holding up the
others, shows on the desk after three tries, and is then tried less often.

### The desk (`lib/request-replies.ts`, `components/store/request-inbox.tsx`)

Desk options carry `mailReads`, `mailChecked` and `mailStuck`. While the store reads the mailbox:

- "New customer emails have not been checked since ... Tell the owner." appears after twenty minutes
  without a full read.
- "N emails in the store mailbox could not be brought in. Tell the owner." appears while any email
  has failed three times.
- Once the store both sends the replies and reads the mailbox, a computer's check-ins no longer
  matter and its notices are not shown.

With the switch off every word on the desk is as it was.

### Small changes to the doors

- `lib/request-mailbox.ts`: exports the mailbox address, the own-address list, the message size and
  the quote-stripping helper; takes the actor name, a spam mark and a "text already prepared" mark
  from the caller; and has the one-email-one-place guard described above. The bridge's calls are
  unchanged.
- `lib/request-external.ts`: takes the actor name for change history from the caller. The bridge's
  calls are unchanged.

## Files

`lib/mailbox-reader.ts` (new), `drizzle/0047_mailbox_reader.sql` (new), `db/schema.ts`,
`lib/request-mailbox.ts`, `lib/request-external.ts`, `lib/request-replies.ts`,
`components/store/request-inbox.tsx`, `worker.ts`, `tests/mailbox-reader-v1.cjs` (new, added to the
release gate), `tests/request-mailbox-v1.cjs`, `tests/request-desk-v1.cjs`,
`tests/change-history-system-v1.cjs` (knows the tenth scheduled job), `scripts/release-check.mjs`.

## Tests run

- `npm run check:release`: TypeScript and every isolated suite (result line under "Deployment and
  observed result").
- New `tests/mailbox-reader-v1.cjs`: in-memory database with every migration, a recorded stand-in
  for the mailbox provider and one for the mail provider, synthetic addresses, no network. It
  covers: off by default and off on an unreadable switch; no key; one attributed request with the
  sender's own words and one staff alert; nothing read or filed twice, by this reader, by a
  computer's bridge afterwards, or by this reader after its own notes are wiped; a second email
  joining its conversation; every row of the table above; HTML-only mail, a Latin-1 body, files
  only, a reply under the quote and a forward; a reply sent from the mailbox resolving its request
  with the same row a bridge would write; every key and provider failure, the single owner alert and
  recovery; one unreadable email with its pauses; usage limits; a message deleted between list and
  read; paging, the twelve-per-run cap and oldest-first order; more mail than one check can list;
  switching off and on again; a switch-on moment that has not come yet; that every provider call was
  a read; hostile HTML within a time bound. The mailbox stand-in refuses a list call that asks for
  anything other than mail after a moment in time.
- The same test was run against thirteen deliberate breakages of the reader (for example: Spam and
  Trash not read, a partial read counted as full, a customer hidden by the spam folder, the bookmark
  moving while mail waits). It failed on each one.
- `tests/request-mailbox-v1.cjs`: an email already filed is not copied into a newer request of the
  same conversation.
- `tests/request-desk-v1.cjs`: the two new notices, and a computer's notices hidden only when the
  store both sends and reads.
- `tests/change-history-system-v1.cjs`: the reader runs once on the five-minute schedule with the
  shared environment.

No real mailbox was read, no real provider was called and no request was invented in the live store.

## Runtime settings

Secrets, set on the store's Worker only after the owner's approval. Names only; values are never
written here or in the repository:

- `MAILBOX_GOOGLE_CLIENT_ID`
- `MAILBOX_GOOGLE_CLIENT_SECRET`
- `MAILBOX_GOOGLE_REFRESH_TOKEN`

Nonsecret, D1 `settings`:

- `mailbox_read_v1` = `{"mode":"store","since":<milliseconds at switch-on>}`. Not set by this
  release.

To switch it off again, delete `mailbox_read_v1`. To remove the store's access entirely, delete the
three secrets. Requests already filed are unaffected.

## Deployment and observed result

All times UTC, Dec 4 2026.

- **Source.** Commit `c4b62f0` on shared `main`, 22:36:51. Follow-up `828d3b6`, 22:46:05: the list
  call asks only for mail received after a moment in time, and the test's stand-in refuses anything
  else. Nothing else changed.
- **Gate.** `npm run check:release` before each push: "Release checks passed: TypeScript and 175
  isolated suites." GitHub `release-check`: success at 22:39:51 (`c4b62f0`) and 22:49:42
  (`828d3b6`).
- **Deployment.** Workers Builds success at 22:40:44 and 22:50:00. The provider recorded the two
  Worker versions and deployments at 22:40:39 and 22:49:55. The first build applied migration 0047
  before it deployed.
- **Live checks.** Home page 200 at 22:40:45 and 22:50:02. At 22:44:09 the live database had the two
  new tables and the index, both tables empty.
- **Switched off, confirmed.** `mailbox_read_v1` is not set. At 22:46:44 the Worker held twelve
  secrets and none of the three mailbox secrets (names listed only). `reply_delivery_v1` is still
  `{"mode":"store"}`, `customer_care_v1` is unchanged and `reply_ai_v1` is still paused.
- **Scheduled runs on the new versions.** The provider's runtime record shows the five-minute run
  executing on the first version at 22:45:39 and on the follow-up at 22:50:39. At 22:54:35 both
  reader tables were still empty: with the switch off the reader read nothing and wrote nothing.
- **Change history.** `node scripts/change-history-import-v1.mjs --remote` ran at 22:53. Both source
  commits, their checks, both Worker versions and both deployments are in change history (read from
  the database). The Changes page itself was not opened: no administrator session was available.
  The provider audit-log source reports unavailable with the current login.
- **Mailbox audit, 22:47 to 22:56.** Read on the owner's computer from its own copy of the contact
  mailbox, Spam and Trash included, for the previous fourteen days (newest email 21:02). Of the 75
  emails whose sender is neither the store nor a no-reply address, 18 are on the desk, 5 were
  answered straight from the mailbox, and 52 are sales pitches from suppliers and vendors (every
  subject line read). No customer email was found waiting unseen. No address or text was copied out
  of that computer.

Not observed: the desk screen (no administrator session), and any real mailbox read by the store.
The reader's first real run happens at switch-on.

## Later the same evening

All times UTC, Dec 4 2026. No code changed after `828d3b6`.

- **Record commit.** `d794786` added the section above at 22:55:50. GitHub `release-check` success
  at 22:58:48, Workers Builds success at 23:00:24, home page 200 at 23:00:26.
- **Still switched off.** At 23:01:09 `mailbox_read_v1` was not set and both reader tables were
  empty. At 23:05:18 the Worker held twelve secrets and none of the three mailbox secrets.
- **Rehearsal tool prepared, not run on real mail.** It is kept on the owner's computer, outside
  this repository. It loads `lib/mailbox-reader.ts` unchanged, applies every migration to an
  in-memory database, and lets the reader reach the network only through a guard that passes the
  token exchange and the GET list and single-message calls and refuses everything else. At 23:05 it
  passed against a local stand-in mailbox of fifteen synthetic emails: two runs, eleven filed (one
  of them under Spam), and one sent email, one draft, one list email and one automatic answer left
  alone. It has not touched the real mailbox. That waits for the owner's approval.
- **Mailbox recheck, 23:06.** The owner's computer's copy of the contact mailbox had synced at
  23:05:21. Three emails from outside senders arrived in the previous eight hours: one is on the
  desk as a request, one is on the desk joined to its conversation, and one is a supplier pitch left
  in the mailbox. No customer email was waiting unseen.
- **One old unsent draft retired by a direct database change, 23:10:45.** A reply the AI drafted on
  Nov 2 for a vendor's marketing pitch (request `ae0752ff`, draft `7550126c`) was still `ready`:
  staged for a computer's send box, never approved, never sent. The owner's rule since Dec 1 is that
  no AI-written reply waits in a send queue, and the one-time cleanup in `retireStaleReplyDrafts`
  only reaches drafts older than its fixed Oct 28 cutoff. The row was set, by its exact id and only
  if it was still revision 7, `ready`, unapproved and unlocked, to exactly what that cleanup writes:
  revision 8, `cancelled`, reason `retired_reply_policy_v2`, no ready id. The store now refuses a
  send of it from any computer and reports it to computers as retired, and the desk shows "Old draft
  removed" on that conversation. Read back at 23:10: no draft is `ready` (53 sent, 10 waiting for
  staff, 9 cancelled). This was a direct database write. Change history records it at 23:10:47 as
  "Unattributed database change", and no actor is claimed for it here. The request itself was not
  changed and stays in progress for staff.

## Outstanding gaps

- **Not switched on.** It needs the owner's approval to give the store a key to the contact mailbox.
  Until then a connected computer still brings new customer email to the desk.
- **The key planned for it is broader than reading.** The existing sign-in for that mailbox also
  allows sending and changing mail. The store's code only reads with it (asserted in the test), but
  the key itself is not read-only. A read-only key would need a new sign-in by the owner.
- **The provider project and its usage limits are shared** with the owner's other tools that read
  the same mailbox. The reader's normal cost is one list call every five minutes.
- **Not verified against the live provider.** The reader has only run against a stand-in built from
  the provider's documented behaviour. Its first real run happens at switch-on and must be watched.
- **A reply sent straight from the mailbox before the desk has the customer's email** does not mark
  that request answered later. Staff resolve it by hand.
- **Mail that arrives while the switch is off** is left to the other reader. Turning the switch on
  never reaches back.
- **Automatic mail from other companies is left in the mailbox** (delivery reports, no-reply
  notices, list mail from non-customers). It is not shown on the desk.
- **Sales pitches will show on the desk under Spam.** A computer's bridge chose which email to bring
  in and left supplier and vendor pitches in the mailbox. The store's reader brings in every email a
  person may have written, so that a new customer is never left out. The mailbox door's existing
  pitch check files a pitch under Spam with no staff alert, and so does the provider's spam folder
  for a stranger. In the fourteen days audited above that would have been 52 emails, about four a
  day, 39 of them from the provider's spam folder. A pitch the door's check does not recognise
  arrives as a normal request and staff mark it Spam.
- **Before switch-on, one rehearsal on real mail.** After the owner's approval and before the switch
  is set, the reader should be run once on the owner's computer against the real mailbox with an
  in-memory database, printing outcome counts only, so its first meeting with the provider's real
  answers is not on the live desk.
- **A reply with the customer's words between quoted lines** keeps only the words before the first
  quote.
- **Attachments are named, not copied.** Staff open the mailbox to see them.
- **Bounces are not shown on the desk**, a store-sent reply still starts a new conversation in the
  customer's mail app, and automatic store mail still signs with the standing default name. These
  are unchanged from Release 2.
- **Scheduled-run budget.** The reader shares one scheduled run with nine other jobs. A normal run
  is about five database queries and two provider calls; a backlog run is capped at twelve emails.
  The platform's per-run limits were not measured under a backlog.
