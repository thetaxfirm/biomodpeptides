# Manager-approved lab reports, December 1, 2026

Author: Claude, website desk. Owner instruction on the content staff's approved uploads: "if he put them up its fine." Requests 1 to 4 in Admin > Website updates, each approved by the store manager after the desk's note that the report prints a laboratory batch and not the vial lot.

## Change

Commit 5a7ddbe. Four products now show their independent laboratory report:

| Product | Vial lot | Batch printed on the report | Laboratory and report | Purity | Measured |
|---|---|---|---|---|---|
| 5-Amino-1MQ 50 mg | 704-50-0001 | AMINO-50-159-26 | AxisPharm 19Nov2026-03 | 99.1% (table); conclusion states 99.3% | 48.7 mg |
| Selank 10 mg | LYO-028-2608-02 | 001-b | ILS Laboratories COA-2026-956699 | 99.38% | 10.3 mg |
| Semax 10 mg | LYO-029-2608-01 | 001-R | ILS Laboratories COA-2026-956700 | 99.18% | 10.57 mg |
| SLU-PP-332 5 mg | 705-05-0001 | SLU-5-205-26 | AxisPharm 19Nov2026-13 | 99.3% | 4.7 mg |

Correction to the desk's first notes on requests 2 and 3: those reports are from ILS Laboratories, not Vanguard.

How the lot is handled: `lib/coas-reconciliations-v1.json` carries `confirmed_report_lot` and `confirmed_by` on these four associations. `reportCoversLot` in `lib/testing.ts` accepts a report for a lot when it prints that lot, or when the reviewed record carries the manager's confirmation for exactly that vial lot and that document. The product page shows Lot (vial), Report lot (as printed) and a sentence stating the manager's confirmation. A later lot change, or another document with the same batch text, fails closed. The SLU-PP-332 report prints no strength; the same confirmation covers it. Original PDFs are hosted unchanged under `/certificates/` (SHA-256 0fd81c8c, cbf33205, 84bbca00, 88416773). Reports for 5-Amino-1MQ and SLU-PP-332, whose product pages are held from search, are served noindex.

Not published: request 5, Wolverine 20 mg lot 702-20-0001. Its report records a failed identity test. It stays with the owner.

## Verification

- `npm run check:release`: TypeScript and 169 isolated suites passed; `npm run build` completed.
- Updated suites: `label-lot-reports-v1` (23 matched, both lots kept, confirmation limited to one lot and one document), `product-batch-v1`, `search-readable-facts-v1`, `product-description-v1`, `certificate-hold-noindex-v1`.
- Live checks are recorded below after deployment.

## Live verification, 2026-12-01T22:09:56Z

- All four `/certificates/` PDFs return 200 `application/pdf` and hash to the uploaded originals. The 5-Amino-1MQ and SLU-PP-332 files carry `X-Robots-Tag: noindex, nofollow`.
- `/api/store/state`: 23 "Lab report available" (19 before), 24 "Update in progress", 5 "COA available on request". Each of the four products reports its vial lot, the printed report lot, the confirmed vial lot and its report reference. Wolverine 20 mg remains "Update in progress".
- `/product/selank` and `/product/slu-pp-332` render Lot, Report lot, purity, measured content, the confirmation sentence and the "Read original certificate" button.
- Requests 1 to 4 finished as done with the commit, product URL and verification time.

## Gaps

- The signed-in admin views (Website updates, batch record editor) were not opened live.
- The certificate dialog was not opened in a browser; the page markup and the PDF addresses were checked.
