# Reply desk: an email the store has ruled off the desk stays off it, whoever brings it (v2)

Date: December 13, 2026. Author: Claude. On December 11 the owner was asked whether every new email should be
checked the next day and answered yes on December 13. This is what the check found, and the fix made the same
evening. It follows `docs/mailbox-single-filer-release-2026-12-11-v1.md` and corrects two of its sentences.

## What the check found

Read-only look at the live store on December 13 just after 10:03 PM Pacific (December 14, 06:03 UTC), covering
everything since v1 went live on December 12 at 03:17 UTC.

- The store's five-minute mailbox read was healthy: last full read 06:00:39 UTC, no error, no alert.
- Nine emails reached the mailbox in those two days, and the store dealt with all nine. One was a reply in an
  open conversation; the store joined it to its request two and a half minutes after it arrived. Four had been
  marked as spam by the mailbox provider and came from strangers; the store filed them under Spam with no staff
  alert. Four were list or marketing mail from strangers; the store left them off the desk, as its rules say.
- An independent read-only copy of the mailbox's message list, kept on an owner computer, shows the same nine
  emails and no others. No customer email arrived in those two days, and none was missed.
- Change history since v1: six entries by "Store mailbox reader" and one by "Jarvis mailbox import".
- That one entry is the finding. At 18:00 UTC on December 13 one of the four marketing emails arrived. The
  store's read left it off the desk at 18:05. At 06:03:36 UTC on December 14, twelve hours later, a second owner
  computer handed the same email over. v1 passed mail the store's rules leave out back to the desk's door, to be
  filed as the computer gave it. The door's own sales-pitch check did not recognise this one, so it became a new
  request and staff were sent one alert.

So two sentences of the v1 record were wrong for exactly this kind of mail: "nothing a computer brings is
dropped" was the cause, and "the desk shows the same either way" did not hold while that computer was on.

## Change

A ruling of the store now stands whichever way the email arrives.

- Ruled off the desk, and no longer filed from a hand-over: mail no person wrote (an automatic answer, a delivery
  report), list and marketing mail from a stranger, a draft, mail with no sender, the store's own mail, and a
  reply somebody sent from the mailbox. These are the rulings the five-minute read has made since December 7.
- It holds both ways round. If the five-minute read ruled earlier, the hand-over is not filed and the mailbox is
  not asked again. If the hand-over is the first to reach the email, the store reads it once, makes the same
  ruling, notes it, and does not hand it back.
- List mail from somebody who is already a customer (an order, or a request that was not thrown out) is still a
  customer writing in. The store files it itself, with a staff alert.
- Unchanged, still handed back and filed as the computer gave it: everything while the switch is off
  (`settings.mailbox_read_v1`) or the mailbox key does not work, mail from before the switch-on, an email the
  mailbox would not give just then or no longer holds, an email already on the desk (the desk's own check keeps
  it from being filed twice), and anything past eight in one hand-over.
- The answer to the computer keeps its shape. A list the door refuses is refused as before.
- No migration. Nothing already on the desk is rewritten or removed.

Files: lib/mailbox-reader.ts (fileHandedOver and its list of rulings), lib/request-mailbox.ts (comment only).
Tests: tests/mailbox-reader-v1.cjs.

## Verification

- `npm run check:release`: TypeScript and 186 isolated suites pass. `BIOMOD_DEPLOY=true npm run build` passes.
- New cases in `tests/mailbox-reader-v1.cjs`, with the suite's stand-in mailbox:
  - The case as it happened: the five-minute read leaves a stranger's marketing email out, and a computer hands
    it over later through the door a computer uses. The answer is "nothing saved, nothing joined", the mailbox is
    not asked, the reader's note is left as it was, and there is no request, no staff alert and no change-history
    entry under either name.
  - The same when the hand-over is the first to read the email: one read, the ruling noted, nothing filed, and no
    second read when it is handed over again.
  - Each ruling on its own: an automatic answer, a draft, an email with no sender, the store's own mail and a
    reply sent from the mailbox.
  - List mail from an existing customer is filed by the store with its own reading and one staff alert. The
    suite's earlier alerts are aged first, so that check is real: an alert can be sent at that point.
  - One hand-over with all three kinds (one the store files, one it rules off the desk, one from before the
    switch-on): the first and the last reach the desk, the middle one does not.
  - Not rulings, so still handed back and filed as given: an email the mailbox dates before the switch-on, one
    the five-minute read has not managed to read yet, one deleted from the mailbox before it could be read, one
    already on the desk, and one already joined to its conversation.
  - A record the door refuses is still refused when it shares its identifier with an email ruled off the desk.
- The new lines were broken on purpose in 19 ways: each ruling removed in turn, each of six other outcomes wrongly
  treated as a ruling, no rulings at all (v1's behaviour), earlier rulings not honoured, a ruling made in the
  hand-over not honoured, earlier rulings honoured only when another email is new or only when the key works,
  and a refused record taken along. The suite failed each time and passes on the real code.
- Live: commit `2d74a95` was deployed by Workers Builds as version `54892c80-410b-4481-b21c-637032f312fa`
  (December 14, 06:25 UTC; December 13, 10:25 PM Pacific), after `b3ac735b-80eb-4647-ba26-36f91ef5216c`. The
  GitHub release check passed. Read-only checks before and after, the same both times: the home page, `/shop`
  and `/api/store/state` answer 200; `/admin` goes to sign-in; the bridge address answers 401 without its key.
  The admin sign-in page opens in a browser with no console errors.
- The five-minute read on the new version, read from the store's own state at 06:30 and again at 06:37 UTC:
  last full read 06:25:39, then 06:35:39 UTC, no error, no alert, nothing waiting. The second computer kept
  checking in throughout (last seen 06:35:57 UTC).
- Gap: that computer has handed nothing over since the release, so the new lines have not yet run on a real
  email. The notes for the four marketing emails are still held, so a hand-over of any of them is now refused
  without asking the mailbox.

## Left as it is

- The request filed at 06:03 UTC on December 14 stays on the desk as a new request, for staff to mark as Spam.
  No live record was edited by hand.
- The second computer and its import were not changed. With this release it can stay on or be switched off, and
  the desk shows the same either way for mail the store has ruled on.
- Past eight emails without a note in one hand-over, the rest are filed as given, as before. The reader keeps
  its note of an email for about two days after its bookmark has passed it; an older email handed over is read
  afresh and ruled on again, up to eight at a time.
- A ruling is the one made when the store first read the email. List mail from a stranger who becomes a customer
  later stays off the desk; what that customer sends afterwards is filed.
- The door's sales-pitch check was not changed. It did not recognise the email in this case; list mail no longer
  reaches it from a hand-over.

## How to read the change history from here

From 06:25 UTC on December 14, an entry by "Jarvis mailbox import" means the store had not ruled on that email
itself: the switch was off, the key or the mailbox was in trouble, the email was from before the switch-on, or
it was past eight in one hand-over. The reader's note for the same email says which. An entry of that kind for an
email the reader had noted as left out would mean this fix did not hold.

## Biomod Pro

Carried over: Biomod Pro store release v10 (`docs/biomodpro-store-v10.md` in that repository), published December
13, 2026 (10:27 PM Pacific) as Worker version `cc5d1732-d561-4ed7-9a03-0d4963fe11d8`. The merge had no clashes
(`08792cd`), there was no database update, and the grown suite passes in its gate (TypeScript and 122 isolated
suites; built store 17 passed, 0 failed). Nothing a Biomod Pro visitor or staff member sees changed: that store
has no mailbox key, its mailbox switch is not set and it has no bridge key, so no computer hands it mail and its
bridge address answers 503 "Reply bridge unavailable." as before. Checked live, look-only: its shop pages, admin
sign-in, store state and bridge address answer as they did before, and the two pages whose content changed
differ only in script file names and the build number. That publish was the store's first since its v9, so it
also put live the compound reference change (`a64354c`) that had been merged there and not published: one added
function in one browser file, for pages that store does not serve on its domain.
