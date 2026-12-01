# HEAT silver image captions

Owner-approved December 1, 2026: publish silver captions with selected mirrored letters on the five HEAT products. Keep every bottle and printed label unchanged. The effect is visual styling; it is not represented as protection from automated screening.

## Scope and source

Based on shared main `6180c08` (Ash Taha, manager upload approval). The current `*-brand-v38.webp` images are the authoritative bottle artwork. The new native SVG source files embed lossless conversions of that artwork and add only caption outlines in the lower white space. The served `*-silver-v39.webp` derivatives use lossless compression.

| Product | Caption |
| --- | --- |
| HEAT-T 20 mg | Dual receptor agonist |
| HEAT-R 20 mg | Triple receptor agonist |
| HEAT-R 30 mg | Triple receptor agonist |
| C-HEAT 10 mg | C analogue |
| C-HEAT-S 10 mg | Combination CS |

Caption color is `#85898f`. Original letter order and word spacing are retained; selected individual glyphs are horizontally mirrored. No lines, specks, blinking, or additional receptor-name subtitles are added.

The five shared image mappings in `lib/vial-branding-v37.json` update storefront and image metadata consumers together. Only their enlarged-gallery frames are widened to retain the captions. Other artwork, identity records, publication holds, stock, pricing, lab documents and runtime data are unchanged.

## Verification

- A decoded-pixel comparison for all five derivatives found zero changes outside the caption strip. The complete bottle artwork is identical to the current v38 images.
- Actual changed pixel bounds are within y928–976 on the original 1080 × 1080 canvas.
- All five served files are 120,002–125,370 bytes, below the existing 150 KiB limit.
- `tests/heat-image-captions-v1.cjs` checks exact five-product scope, original image preservation, caption sources, mirrored styling and enlarged-view bounds. It is part of the release gate.
- The shared image component regression checks that HEAT uses the widened gallery view while BPC-157 retains the existing view.
- `npm run check:release` passed TypeScript and 169 isolated suites. `BIOMOD_DEPLOY=true npm run build` passed its complete gate and production build.
- The real shared `ProductImage` output was checked in a browser at desktop width and 390 px mobile width. Normal and expanded frames retain the complete captions; mobile had no horizontal overflow. No original bottle label was changed.
- Live deployment verification follows publication; exact source/build/deployment evidence is appended to the shared change history.

## Affected surfaces

Home and shop cards, search, product galleries and alternate sizes, mixed-pack builder, mini-cart and full cart, comparison/testing thumbnails, and image metadata wherever the existing publication policy permits it. Shared image resolution is used by all these consumers. Tiny cart thumbnails include the caption but are not a readable replacement for the product name.

Public product URLs: `/product/heat-t-20mg`, `/product/heat-r-20mg`, `/product/heat-r-30mg`, `/product/c-heat-10mg`, `/product/c-heat-s-10mg`.

## Rollback

Revert this release commit to restore the five v38 mappings and the prior enlarged-view framing. No database migration or runtime setting change is involved. Exact source/build/deployment evidence is recorded in the shared change history after publication.
