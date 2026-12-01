# Home page release, December 1 2026 (v1)

Commit `c84ecc6` on `main`. Owner request: use the "Research, by design." picture on the front page and fix the review findings, without changing site colors.

## What changed

- **Front page picture.** The hero is the owner's three-product picture (`public/brand/biomod-research-by-design-v38.webp`, 2172x724, 68 KB). On desktop each product links to its format: bottle to `/softgels`, vial to `/shop`, spray to `/collections/research-sprays`. On phones the headline and Shop button come first, then the products cropped large. The `h1`, the sentence under it and the Shop button text are unchanged.
- **Shorter vial grid.** The home page shows eight vial cards. Every other reviewed vial is listed as a plain link under "More research vials", so each keeps a home page link without a click. Load more still works.
- **Softgels and sprays.** Each format has two product cards and a "View all" link on the home page. The two small text links they replace are gone.
- **Pack offers.** The 3, 5 and 10-pack boxes lead with the saving in larger type (home and shop).
- **Product page pack boxes.** Larger type for the pack name, price, per-unit price and saving.
- **Colors.** Unchanged. A recolor of the dark bands was tried in preview and removed at the owner's direction before release.

## Checks

- `npm run check:release`: TypeScript and 167 isolated suites passed. `tests/product-discovery-v1.cjs` and `tests/vial-artwork-weight-v1.cjs` were updated for the new layout and hero file.
- Production build passed.
- GitHub "Website consistency" passed for `c84ecc6`.
- Live, read-only: home page 200; hero image 200; eight vial cards with Add to cart enabled, twelve vial links, four format cards; footer and pack offers still plum and lilac; no horizontal overflow at 1800 px.
- Preview build of the same code: desktop 1440, tablet 768 and phone 375 layouts, product links, and the product page pack boxes at 1440 and 375.

## Gaps

- The phone layout was checked on the preview build, not on the live host.
- The picture is 2172 px wide and is shown enlarged, so it is slightly soft on large high-resolution screens. A larger original would fix that.
- Cart and checkout were not part of this review.
