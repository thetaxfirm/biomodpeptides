# Ingredient lab reports record, December 9, 2026 (v2)

Author: Claude, at the owner's direction. Same-day follow-up to `ingredient-reports-release-2026-12-09-v1.md`.

## Change

Commit c183989 (`c1839892907a1616cd61e7699db7f8d4b162d592`).

`lib/ingredient-reports-v1.json` is imported by `lib/testing.ts`, and client components import `lib/testing.ts`, so the whole file is part of the scripts every visitor loads. It carried a block describing a report that is not shown. That block is removed: the file now lists only the reports that are shown. A report attached to a request and not shown is recorded on that request in Admin > Website updates, not in this repository. The `approval` line now states what is shown.

No page, PDF, status text or lot association changed. The 15 products, their 17 reports and the 98% floor are as released in v1.

Files: `lib/ingredient-reports-v1.json`, `tests/ingredient-reports-v1.cjs`, `docs/ingredient-reports-release-2026-12-09-v1.md` (the approval sentence, one table cell and one test note shortened to match).

## Tests

- `tests/ingredient-reports-v1.cjs`: the assertion that named one report is replaced by two general ones. The record has exactly the keys `schema_version`, `approval`, `documents`, `associations`, `recorded_on`, and every purity anywhere in the file is 98% or better.
- `npm run check:release`: TypeScript and 182 isolated suites passed.
- `npm run build` passed locally. The built client and server output was searched: the shown report numbers are present, nothing about a report that is not shown.

## Deployment and live verification

- GitHub checks for c183989: Workers Builds biomod-peptides success, release-check success.
- The live pages load `/_next/static/chunks/shipping-terms-BJHtR64u.js`, the same file name the local build of this commit produced. The previous file name returns 404.
- December 9, 2026, about 10:40 AM Mountain, read-only:
  - All 15 product pages return 200 and show their approved reports and the label lot.
  - `/testing` lists all 17 report numbers.
  - All 17 PDFs under `/certificates/ingredients/` return 200 as `application/pdf` and hash to the recorded originals.
  - The 25 script files those pages load were read in full and carry only the shown reports.

## Gaps

- The signed-in admin views were not opened.
- Desktop and phone layout were not checked again; no markup or style changed.
- Repository history is unchanged. Nothing was force-pushed.
