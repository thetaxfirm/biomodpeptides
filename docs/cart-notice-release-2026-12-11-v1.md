# Cart loading: no false error notice when a page is shown again (v1)

Date: December 11, 2026. Author: Claude (found during the live check of the Terms of Sale release the same day
and set aside as its own task; not an owner request).

## Change

A visitor who was only reading a page sometimes got a red notice: "A newer cart or account update has started.
Retry to load the current details." Nothing was wrong when it showed. It was seen twice on plain loads of
`/terms-of-sale` on December 11, and three earlier records noted it as existing behavior
(`docs/ingredient-reports-release-2026-12-09-v1.md`, `docs/seo-work-log/2026-12-02-claude-v1.md`,
`docs/seo-work-log/2026-11-26-claude-v1.md`).

Cause: the store reloads the cart and account on its own in three cases: when a tab is shown again, when a sale
starts or ends, and once, on the visitor's first press, after a first load that failed. When a second reload
starts before the first has answered, the first is overtaken: the newer one carries the cart. `refresh()` in
`components/store/provider.tsx` rejects an overtaken read with that message, and those three callers showed
every rejection to the visitor. A page opened in a background tab and then looked at does exactly this: its
first read is still loading when the tab is shown.

- Those three reloads now say nothing when their read was only overtaken. The rejection carries a mark
  (`overtaken`), and only these three callers look at it.
- What stays as it was: `refresh()` still rejects with the same message, so a visitor's own action that was
  overtaken still gets the notice (the cart page's Retry button, saving to the wishlist). A load that really
  fails is still reported ("Account and cart access could not load. Please retry.") and still sets the page's
  load error, also when it is the newer of two reloads. Cart contents, prices, checkout and the check for
  out-of-date prices are untouched.
- New suite `tests/store-background-refresh-quiet-v1.cjs`, in the release gate: 18 cases on the real provider
  and the real cart page, with each read of the store state answered in a chosen order. 10 fail on the code as
  it was. 8 are guards that pass before and after: real failures, overtaken visitor actions, an account change.
  Four broader ways to write this fix, each silencing more than it should, were run against the suite; the
  guards refuse every one.

Files: components/store/provider.tsx, scripts/release-check.mjs, tests/store-background-refresh-quiet-v1.cjs.

## Verification

- `npm run check:release`: TypeScript and 185 isolated suites pass. `BIOMOD_DEPLOY=true npm run build` passes.
- GitHub "Website consistency": the run on `95b0b78` was cancelled when the next push arrived three minutes
  later. The runs on `e80476c` and `5f1def3`, which both contain this change, passed.
- Live before (version `9e0960f9-5544-44d6-b68b-d451368ac2bc`): two "tab shown again" events back to back gave
  1 red notice while both reads of `/api/store/state` answered 200. Pages opened in a background tab and then
  looked at showed the notice in 2 of 4 loads.
- Live: commit `95b0b78` was deployed by Workers Builds as version `cdcbac1b-c54f-481e-a830-e722a34f92b1`
  (December 12, 03:10 UTC). The cart code it serves, `provider-C5oYqtcE.js`, is the file built from that commit,
  to the byte.
- Live after, in a browser with `?measurement=off`, signed out:
  - Opened in a background tab and then looked at, 7 times over `/terms-of-sale`, `/faq`, `/shop`, `/` and
    `/testing`, plus one reload: no notice, every state read 200.
  - Two "tab shown again" events back to back: no notice, 2 reads 200. Eight in a row: no notice, 8 reads 200.
  - A reload made to fail inside the browser tab only (the site was not touched): exactly 1 error notice. An
    overtaken reload followed by a newer one that fails: exactly 1 notice, the real failure.
  - `/`, `/shop`, `/terms-of-sale`, `/faq`, `/cart` and `/api/store/state` answer 200; `/admin` goes to sign-in.
  - Repeated on the evening's newest version (`d5c35e3c-b5e8-408f-804c-750e54a935c4`, 03:17 UTC, two deploys
    later, serving the same cart file): no notice on load, after two events, after eight, or on three more
    background-tab loads. No failed requests, no console errors.
- Gaps: not checked signed in (no customer or admin session is available to the agent; the reload code is the
  same signed in or out). No phone was used; a restored phone tab takes the same path as a background tab.
- Seen once and not part of this change: while the next deploy was rolling out (03:14 UTC), `/cart` named
  script files that answered 404 for under a minute and stayed on "Loading your saved cart…". A reload after
  the rollout was clean. Noted for follow-up.

## Biomod Pro

Carried over: Biomod Pro store release v7 (`docs/biomodpro-store-v7.md` in that repository), published December
11, 2026 as Worker version `552201ca-a9d3-40b2-a991-9514ec930e3c`. The merge had no clashes (`3149a74`), there
was no database update, and the new suite runs in its gate on Biomod Pro's own products (TypeScript and 122
isolated suites). On biomodpro.com this code runs on the admin sign-in, the admin and the two password pages;
the shop's own pages are a separate site and never ran it. Before, two "tab shown again" events on its admin
sign-in page gave 1 red notice. After, none: on the domain and on the test address, after two events and after
eight, and on pages opened in a background tab. Its shop home page, `/admin` and `/api/store/state` answer as
before, and the sign-in page changed in script file names only. The two stores now behave the same way.
