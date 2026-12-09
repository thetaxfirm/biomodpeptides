# Ingredient lab reports release, December 9, 2026

Author: Claude, website desk. Owner approval on Website updates requests 6, 7, 8, 9, 10, 12, 13, 15, 16, 18, 19, 20, 21, 22 and 23 (sent by content staff, approved by the owner on December 9, 2026; his instruction is recorded on each request).

## Change

Commit 2787a87. Fifteen sprays and softgels now show the independent laboratory reports on their ingredients. These reports print the laboratory's own batch, not the product lot, so they are a separate kind of document from a lot report:

- `lib/ingredient-reports-v1.json` records 17 original PDFs (SHA-256, laboratory, report number, printed batch, report date, purity) and one association per product: product id, slug, identity and the label lot named on the request.
- `ingredientReportsFor()` in `lib/testing.ts` returns them only for that exact product, identity and label lot, only while the product has no lot report, and only at 98% purity or better. They never change `batchStatus` (still `pending`), so structured data, descriptions and the lot-report flows are untouched. The status text reads "Ingredient lab reports available".
- The batch record (product page, COA popup, /testing) lists each report: name as printed, laboratory, report number, lab batch, date, purity and an "Open original PDF" link, under the sentence "Each report prints the laboratory's own batch number, which differs from the lot on your label."
- PDFs are hosted unchanged under `/certificates/ingredients/`, served `X-Robots-Tag: noindex, nofollow` via `public/_headers`.

| Request | Product | Label lot | Reports shown |
|---|---|---|---|
| 6 | APEX 60mg | SPR-004-2608-01 | Semax BIOM2610130847 99.38% |
| 7 | EQUIL 60mg | SPR-005-2608-01 | Selank BIOM2610130848 99.15% |
| 8 | FLUX 1000mg | SPR-007-2608-01 | NAD+ BIOM2610130854 99.72% |
| 9 | FORGE 50mg | SPR-001-2608-01 | BPC-157 BIOM2602040256 99.513% |
| 10 | GLOW 100mg | SPR-002-2608-01 | GHK-Cu BIOM2602040254 99.347% |
| 12 | KLOW 140mg | SPR-003-2608-01 | GHK-Cu BIOM2602040255 99.279%, BPC-157 BIOM2602040256 99.513%, KPV BIOM2602040251 99.695% |
| 13 | NOCTIS | SPR-009-2608-01 | Pinealon 99.72%, Selank 99.15%, DSIP 99.00%, Melatonin 99.93% |
| 15 | SOLARA 20mg | SPR-010-2608-01 | Melanotan II BIOM2610130849 99.94% |
| 16 | ZENITH | SPR-006-2608-01 | Semax 99.38%, Selank 99.15% |
| 18 | BIONIC 60 caps | SOF-002-2609-01 | BPC-157 BIOM2602040257 99.504%, KPV 99.695% |
| 19 | DELTA 30 caps | SOF-007-2609-01 | Pinealon 99.72%, Epitalon BIOM2606190250 99.37% |
| 20 | ERASER 60 caps | SOF-001-2609-01 | Tesofensine BIOM2602040242 98.585% |
| 21 | LUMEN 60 caps | SOF-003-2609-01 | AHK-Cu BIOM2606190251 99.17%, GHK-Cu BIOM2602040254 99.347% |
| 22 | SCULPTOR 60 caps | SOF-004-2609-01 | O-304 Vanguard V260304-10 003 99.57% + 0.18% |
| 23 | IGNITE 35mg | SPR-008-2608-01 | PT-141 BIOM2610130850 99.73% |

Each value was read from the PDF itself (text layer, one page rendered); no document was edited, cropped or re-exported. None of these products is a HEAT product. Reports are shown only at 98% purity or better; a report attached to a request and not shown is recorded on that request in Website updates, not in this repository (see the v2 note of the same date).

## Tests

- New `tests/ingredient-reports-v1.cjs` in the release gate: hashes, 98% floor, noindex header, exact product/lot/identity, server-resolved lots, an inventory lot change and other products fail closed, never counted as a lot report.
- `tests/search-readable-facts-v1.cjs` now expects the ingredient list, not "being updated", on these 15 products.
- `npm run check:release`: TypeScript and 182 isolated suites passed, before and after rebasing on main.

## Deployment and live verification

- GitHub checks for 2787a87: Workers Builds biomod-peptides success, release-check success.
- All 17 PDFs at `https://trybiomod.com/certificates/ingredients/` return 200, hash to the recorded originals and carry `X-Robots-Tag: noindex, nofollow`.
- All 15 product pages return 200 with "Ingredient lab reports available" and links to every approved PDF. `/api/store/state` reports each product's label lot as recorded.
- NOCTIS checked in a browser at desktop and phone width: list readable, no overflow.

## Gaps

- The signed-in admin views were not opened.
- A toast "A newer cart or account update has started" appeared once on a fresh browser session while resizing; it is existing store-loading behavior, not part of this change.
