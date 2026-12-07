# Home page hero returned to plum, December 6, 2026 v1

Author: Claude, at the owner's direction ("it has to be plum color with our other colors").

## Change

The December 1 home page hero used the "Research, by design." picture on a dark brown surface with a near-black brown band (`#110c09`). The owner did not approve brown. The picture's background is now plum and the band is the store plum `#2b1030`.

- `public/brand/biomod-research-by-design-plum-v40.webp` replaces `biomod-research-by-design-v38.webp` (same 2172x724 size, 68.5 KB). Only the background and surface were recolored. The copper mark, white wordmark and the three products keep their original colors.
- `app/storefront-v38.css`: hero band `#2b1030`; heading `#fbf1ea`; paragraph `#d9c7df`; product labels `#e9d9ef`; button text `#2b1030`, hover `#f3d9c6` (the same pair the earlier plum hero used).
- `app/page.tsx`: picture source and alt text.
- `tests/vial-artwork-weight-v1.cjs`: hero file name.

Layout, links, copy, the copper offer bar and menu are unchanged.

## Checks

- `npm run check:release`: TypeScript and 175 isolated suites passed.
- `BIOMOD_DEPLOY=true npm run build`: passed.
- Local preview at 800, 1600 and 375 px wide: plum band and picture, no brown, three product links present.

Deployment and live result are recorded below after publishing.

## Deployment and observed result

- Source commit `d801bdd` on shared main; Cloudflare Workers Builds deployed version `7e6c7498` at 2026-12-07 04:03 UTC.
- Live `https://trybiomod.com/?measurement=off`: hero band computes to `rgb(43, 16, 48)`, the picture loads from `/brand/biomod-research-by-design-plum-v40.webp` at 2172 px wide, and the three product links point to `/softgels`, `/shop` and `/collections/research-sprays`.
- Gap: the change-history importer was not run for this release.
