# Approved HEAT caption revision

December 1, 2026. The owner accepted the five-product v6 preview and previously authorized publication once the captions were right. This release applies that exact preview: silver CAPTCHA-style lettering with more varied letter shape, angle and baseline. It makes no claim that AI cannot read the captions.

## Source and scope

Based on shared main `185cd20`, incorporating Ash Taha's manager-approved lab-report publication (`5a7ddbe`) and release log (`185cd20`). Their source, lab files and metadata remain unchanged.

The five new `*-silver-v40.svg` sources embed the same original v38 bottle artwork. Lossless WebP derivatives match the owner-approved preview pixels exactly. Shared image mappings select the new files for HEAT-T 20 mg, HEAT-R 20 mg, HEAT-R 30 mg, C-HEAT 10 mg and C-HEAT-S 10 mg. Captions remain, respectively: Dual receptor agonist, Triple receptor agonist, Triple receptor agonist, C analogue and Combination CS.

All bottle and printed-label pixels are unchanged. Changes are confined to rows 922–971 on the original 1080px canvas. Caption color remains `#85898f`; no noise lines, dots or blinking are added. Other product artwork, names, identity records, publication holds, inventory, prices and lab documents are unchanged.

## Affected uses

The shared image mapping supplies home/shop/search cards, product galleries and alternate sizes, pack builder, mini-cart/cart, testing/comparison thumbnails and eligible share/schema/sitemap images. Existing enlarged-gallery framing is retained. Header/footer brand marks are not changed.

## Verification

- All five derivatives exactly match the approved preview's decoded pixels, and their files remain below 150 KiB.
- The focused regression checks the five-product scope, original bottle preservation, silver/mirrored caption source and actual caption bounds in normal and enlarged frames.
- `npm run check:release` passed TypeScript and all 169 isolated suites. `BIOMOD_DEPLOY=true npm run build` passed its full gate and production build. Independent review found no issues; the native sources and served-image pixels match the approved preview.
- Exact source/build/deployment evidence and live checks are recorded after publication in the shared administrator change log and the dated publication record accompanying the delivered preview.

Product URLs: `/product/heat-t-20mg`, `/product/heat-r-20mg`, `/product/heat-r-30mg`, `/product/c-heat-10mg`, `/product/c-heat-s-10mg`.

## Rollback

Revert this release commit to restore the five v39 image mappings and their previous regression expectations. No runtime configuration change or database migration is required.
