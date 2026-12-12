# Terms of Sale: the leftover review-draft line is gone (v1)

Date: December 11, 2026. Author: Claude (owner request, from the support team).

## Change

Support asked whether the Terms of Sale wording was correct: the page's last line read "These storefront terms
are a review draft for the rebuilt site." Owner, the same day: "fix this :  does not seem right".

- `/terms-of-sale`: that line is removed. The three paragraphs above it are unchanged, word for word (who may
  buy and for what use; when an order is accepted; the customer's own responsibilities, with shipping and
  returns under their own policies).
- `/international-partners`: "International purchasing and distribution are not enabled in this storefront."
  now ends "are not available through this website." Same meaning, said to a customer and not about software.
- The other four policy pages (research use, shipping, returns and refunds, privacy) were read for the same
  kind of leftover. None found.
- `lib/sitemap-lastmod.ts`: `/terms-of-sale` is dated 2026-12-11.
- `tests/merchant-policies-v1.cjs` (in the release gate) now refuses "draft", "rebuilt", "rebuild",
  "placeholder" and "not enabled in this storefront" anywhere in the copy of the six policy pages.

Why the line was there: it was written on purpose during the rebuild. `docs/search-visibility-v5.md` (October 8)
kept "the existing review-draft status" explicit, and `docs/google-indexing-fixes-2026-11-19-v1.md` left the copy
as the owner's decision. This change is that decision for the visible line only. It does not write, change or
approve any other terms text.

Files: components/store/content.tsx, lib/sitemap-lastmod.ts, tests/merchant-policies-v1.cjs.

## Verification

- `npm run check:release`: TypeScript and 184 isolated suites pass. `BIOMOD_DEPLOY=true npm run build` passes.
- The new guard was run against the copy as it was before: it refuses the removed line, and it refuses the old
  Partners wording on its own.
- Live: commit `2c14646` was deployed by Workers Builds as version `93094cc7-0a28-4e57-8a76-810fc81c721a`
  (December 12, 02:14 UTC). Read-only checks after it, repeated after the next deploy: `/terms-of-sale` answers
  200 with the three paragraphs and no "review draft" or "rebuilt"; `/international-partners` answers 200 with
  the new line; the sitemap dates `/terms-of-sale` 2026-12-11; the home page, `/shop` and `/api/store/state`
  answer 200 and `/admin` goes to sign-in. The page was also opened in a browser and read.
- IndexNow: 200 OK, the 92 sitemap addresses submitted December 12, 02:28 UTC.
- Gap: none for this wording.

## Biomod Pro

Carried over: Biomod Pro store release v6 (`docs/biomodpro-store-v6.md` in that repository), published December
11, 2026 as Worker version `19699218-2674-4b5d-9c32-cddeddfd06d9`. The wording is in its engine source and the
new guard runs in its gate (TypeScript and 121 isolated suites). Nothing a Biomod Pro visitor sees changed: that
store serves neither page (`/terms-of-sale` and `/international-partners` answer 404 there, before and after).
Biomod Pro has no terms of sale page of its own yet; its checkout box links to its shopping information page.
That wording is Biomod Pro's own and the owner's to decide.
