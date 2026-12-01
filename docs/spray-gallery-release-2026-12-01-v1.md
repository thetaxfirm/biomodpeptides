# Spray gallery and on-page contents release, December 1 2026 (v1)

Commit `9a5f520` on `main`. Owner request: list the mg contents on the product page itself, and give sprays the same picture-and-contents gallery as softgels, using the supplied label files and the contents shown on biomodpro.com.

## What changed

- **Spray gallery.** All ten sprays show six views: bottle front, bottle back, front label, back label, full label and Contents. Sprays have no box, so there are no box views.
- **Pictures.** Each spray uses its supplied front-and-back bottle picture (1984x2114, converted to WebP, about 100 KB) and its supplied flat label (769x591 PNG, about 63 KB), stored as `public/products/<slug>-bottles-v2.webp` and `<slug>-label-v2.png`. Source: the "Spray Label" folder of supplied label files in the owner's Dropbox. Nothing was redrawn or retouched.
- **Contents on the page.** Softgel pages list each compound and its amount per softgel next to the price. Spray pages list "15 ml · 200 sprays", the compound or compounds, the amount per bottle and the amount per spray.
- **Spray amounts** are in `lib/spray-details.ts`. They match biomodpro.com (`lib/product-amounts.ts` there), the label files, and the catalog total for the eight sprays that have one. Blends list only the combined amount. NOCTIS has no per-spray amount because its label prints none.
- **Colors.** Unchanged.

## Checks

- `npm run check:release`: TypeScript and 168 isolated suites passed, including the new `tests/spray-gallery-v1.cjs`.
- Production build passed.
- Live, read-only: spray and softgel product pages 200; new pictures 200; FORGE page shows six working gallery views and the contents block; KLOW shows the blend wording; CHISEL shows "Contents per softgel".
- Preview build of the same code: EQUIL and BIONIC at 1440 px, KLOW at 375 px, no horizontal overflow.

## Gaps and notes

- NOCTIS and ZENITH now list 111 mg and 100 mg, as biomodpro.com does. The catalog's own size text for those two still reads as awaiting confirmation; both remain on review hold.
- The label pictures show the first lot and its dates. The gallery caption says the lot and dates on a customer's bottle may differ.
- The label artwork carries the older "biomod peptides" lockup.
- Spray cards in listings still use the earlier single-bottle picture.
- The phone layout was checked on the preview build, not the live host.
