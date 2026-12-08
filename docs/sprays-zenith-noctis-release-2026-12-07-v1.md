# ZENITH and NOCTIS listed with the other sprays, December 7, 2026 (v1)

Author: Claude, at the owner's request.

## Request

The Sprays link in the navigation bar opened `/collections/research-sprays` with eight products. The store sells ten sprays. ZENITH and NOCTIS were missing.

## Cause

Both products were on a publication hold in `lib/seo-policy.ts` and were absent from `lib/seo-publication-v1.json`, because older source records disagreed on the bottle total (NOCTIS 110 mg or 111 mg; ZENITH 100 mg or 20 mg). The collection page, the home page spray links, search listings and the sitemap all read those two lists, so both products were left out everywhere except direct links and the shop filter.

## Resolution

The bottle totals were settled in the December 1 spray release: `lib/spray-details.ts` lists NOCTIS 111 mg and ZENITH 100 mg, matching the supplied bottle label files and biomodpro.com. This release carries those totals through and lifts the hold.

- `lib/catalog-facts-v2.json`: size is `111mg / bottle` (NOCTIS) and `100mg / bottle` (ZENITH) in place of the pending-confirmation text; descriptions state the total.
- `lib/seo-policy.ts`: the two publication holds are removed.
- `lib/catalog.ts`: the two "confirm the specification" notes are removed.
- `lib/seo-publication-v1.json`: both slugs added (37 published products).
- `lib/collections.ts`: collection description and intro name both blends.
- Tests updated for ten sprays and 37 published products: collections-v1, product-discovery-v1, product-schema-identifiers-v1, editorial-vial-links-v1, shop-item-list-v1, seo-http-v7.

Prices, stock, CAS numbers, images and the NOCTIS rule of no per-spray amount are unchanged.

## Affected URLs

`/collections/research-sprays`, `/`, `/shop`, `/product/noctis-blend-spray`, `/product/zenith-semax-selank-spray`, `/sitemap.xml`, `/llms.txt`, `/api/store/state`.

## Checks

`npm run check:release`: TypeScript and 176 isolated suites passed.
