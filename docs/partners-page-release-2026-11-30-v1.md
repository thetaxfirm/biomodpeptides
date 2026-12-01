# Partners page: one screen for the affiliate program, Nov 30 2026

## What the owner asked

> "i dont understand what is goin on here. we chaned the system. but its not working. organize this
> so its simple and organized and funcatinoa and covers all our bases like irs tax stuff, and get the
> person to sign up"

## What was wrong

Nothing in the program was broken; nothing had been started, and the page did not say so.

- Production held two invitations, both saved with an address only (one before the Nov 21 form went
  live, one two days earlier). Neither had a name, a discount, a commission or a code.
- No invitation email had ever been sent (`affiliate_invitation_emails` empty), so neither person had
  been told. No one had signed up: zero partner records, zero tax forms.
- The talking points every partner signs had never been published, so a partner who did arrive could
  not have finished signing.
- Admin > Affiliates was three releases stacked in the order they were built: an invitation form, an
  invitation list, the agreement text, an applications list with its own review form, a second list of
  the same people for offers, W-9s and payments, a 1099 report, a commission table and an activity
  log. The same person appeared in up to three places and no place said what to do next.
- "Save invitation" stayed grey until all five fields were valid, with no word about why.

## Now

Admin > Affiliates is one page, `components/store/partners-admin.tsx`, read top to bottom.

1. **Is the program ready for someone to sign?** Five yes/no lines: agreement, sign-ups open,
   invitation email, tax number storage, the "What you can say" page. A no says what it blocks and
   links to the fix.
2. **Add a partner.** Email, name, customer discount, partner commission, code. The button is always
   pressable; an empty field is pointed at by the browser, and the two things it cannot judge (code
   format, where the code works) are said in words. Saving opens the invitation email to read, and
   it sends only when the owner presses "Send this email".
3. **Who is in the program.** A chart, one line per person: name, code, customer discount, partner
   commission, a tick for each of the five steps, and who it is waiting on (added the same evening
   after the owner asked for "who is in the affiliate program in a chart").
4. **What to do next.** One row per person, whether they are an invitation, a signed-up partner or
   both. Each row shows their terms, a five-step line (terms set, invitation sent, signed up, tax
   form + ID + signature, approved), and either "Your move" with one button or "Their move" with
   what is still missing. The buttons are Set terms, Email the invitation, Check tax form and
   Approve. Everything else for that person is under More: change terms, signed packet, in-person
   sale, payout, suspend. Removed and turned-down people fold away below.
5. **Pay and taxes.** One line per earning partner: W-9 status, ready to pay, paid in the year, and
   whether a 1099-NEC is due. The rules are stated in three lines. Tax year and the accountant file
   sit together. Every attributed order, with the refund and dispute review, is one fold below.
6. **Program documents and sign-ups** and **History**, folded.

The partner's own page (`/account/affiliate`) is unchanged.

## What did not change

No route, table, migration or stored value changed. The page posts the same actions to
`/api/affiliates` and `/api/affiliates/onboarding` that the earlier screens did, so every server
rule still holds: owner-only terms, invitations, payouts and reveals; a second administrator for a
staff member's own application; no payout without a verified W-9; audited TIN and license reveals;
immutable signatures and payouts; the 1099 threshold of $2,000 from 2026.

Two behaviours are new on the screen and use existing actions:

- **Approve** is one button. It sends the `review` action with the partner's signed code and the
  note "Approved: packet signed and W-9 checked." It is offered only after the packet is signed and
  the W-9 is marked checked, an order the old form did not enforce on screen.
- **Set terms for someone who already signed up** sends the existing `offer` action instead of
  `inviteTerms`, from the same form.

Removed: `components/store/affiliate-invitations.tsx` and its stylesheet, and
`AffiliateOnboardingAdmin`. The staff branches of `affiliate-program.tsx` went with them; that file
is now the partner's page only.

## IRS coverage, as built

| Need | Where it lives |
| --- | --- |
| W-9 before any payment | Partner enters it at sign-up; payout refuses without a verified one |
| Name and number match | Owner's "Check tax form" panel, beside the license photo |
| Number kept safe | Encrypted at rest, last four on screen, full reveal owner-only and recorded |
| Signed certification | W-9 perjury certification inside the e-signed packet, with time, IP and document hash |
| Contractor status | Stated in the published agreement the partner accepts |
| Payment record | Append-only payouts with date, method and reference |
| 1099-NEC list | Per-year report at $2,000 from 2026, corporations flagged, missing W-9s warned |
| Filing | One file for the accountant with legal name, tax number, address and total |

Not built, by earlier decision: W-8BEN (US partners only) and filing with the IRS itself.

## Checked

| Surface | Check |
| --- | --- |
| Release gate | `BIOMOD_DEPLOY=true npm run build`: TypeScript, the isolated suites and the production build |
| Server flows | Built Worker with local D1: `affiliate-worker-v1`, `affiliate-onboarding-worker-v1`, `affiliate-invitation-terms-worker-v1` |
| The page itself | New `tests/partners-admin-browser-v1.mjs`, real Chrome against the built Worker, nine steps: today's state, the save button, approving the talking points, set terms to email preview to send (stubbed provider), check tax form to approve, payout to the 1099 line, a partner waiting on paperwork, remove, phone width and night mode |
| Privacy | The full tax number is absent from the page until the owner asks for it |
| Layout | No sideways scroll at 1280px or 375px |

Synthetic people at `example.invalid` only. No real partner, tax number, order or email was used,
and no invitation was sent by this release.

## Owner's next steps

1. Read the "What you can say" page and approve it (ready check, "Read and approve").
2. Set terms for each of the two people on the list.
3. Read each invitation and press send.

## Gaps

- No signed-in live check of the owner screen: Claude cannot sign in to the admin. The first real use
  is the owner's own.
- No real invitation email has been sent, so inbox placement is unconfirmed until the first send.
- The browser suite needs an external Playwright install, so it is run by hand and is not in the
  release gate.
- `affiliate-program.tsx` carries two lint findings that predate this change (a state reset inside
  an effect, a plain link to /contact). Left as found.

## Live record

- Source commit 7c62894 on main (author Ash Taha via Claude), pushed 2026-12-01 03:10 UTC (Nov 30,
  10:10 p.m. Eastern). GitHub "Website consistency" check: success. Worker `biomod-peptides` version
  c536a1ce-4b89-4a71-8b17-14752eaade93 at 03:14:29 UTC, 100% of traffic.
- Read-only live check, signed out: `/account/affiliate` returns 200; the live script it loads
  carries "Is the program ready for someone to sign" and no longer carries "Affiliate program
  management".
- The chart followed as the next commit on main the same evening; its Worker version is in the
  change history.
- Production data unchanged by either release: 2 invitations without terms, no partner records, no
  invitation emails.
