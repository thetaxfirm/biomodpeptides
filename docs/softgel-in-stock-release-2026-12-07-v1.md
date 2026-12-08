# Six softgels released from preorder to stock, December 7, 2026 (v1)

Author: Claude, at the owner's request.

## Request

Owner instruction in chat, December 7, 2026: switch the six softgels that have a lot on record (AZURE, BIONIC, DELTA, ERASER, LUMEN, SCULPTOR) from preorder to available at full price. CHISEL and NEXUS have no lot on record and stay on preorder until the owner gives a dispatch date. The ten sprays are unchanged.

## Cause

The October 12 preorder release put all eight softgels and all ten sprays on a 15% preorder with the estimate "early November 2026". That estimate passed, so every surface showed "Awaiting confirmed dispatch date" (`currentDispatchEstimate` in `lib/sales.ts`). There is no automatic release: a product stays on preorder until someone switches it off. Softgel orders were already being filled from stock while the listing still described a preorder and took 15% off.

## Runtime change: production D1 `biomod-peptides`, `product_overrides`

One attributed batch at 2026-12-08T05:24:10Z (9:24 PM Pacific, December 7) set only the `preorder` key on six rows to `{"enabled":false,"percentOff":15,"ships":"early November 2026"}`. This is the value the product editor saves when "Offer as preorder" is switched off, so the editor still shows the preorder panel and staff can switch it back on.

| Product | ID | Before (single bottle) | After |
| --- | ---: | --- | --- |
| BIONIC | 776 | $160.65 preorder (base $189.00) | $189.00, In stock |
| LUMEN | 777 | $192.95 preorder (base $227.00) | $227.00, In stock |
| SCULPTOR | 778 | $203.15 preorder (base $239.00) | $239.00, In stock |
| AZURE | 779 | $93.50 preorder (base $110.00) | $110.00, In stock |
| DELTA | 781 | $152.15 preorder (base $179.00) | $179.00, In stock |
| ERASER | 852 | $152.15 preorder (base $179.00) | $179.00, In stock |

Base prices, saved pack prices and stock quantities on those rows were not touched. CHISEL (782), NEXUS (780) and the ten sprays have no saved `preorder` key and keep the source default (preorder on). Fixed and mixed packs keep the existing 10/15/20 percent pack discounts, now on the base price. Existing orders keep their saved purchase terms.

`change_events` holds six `product.update` records for the batch, attributed to `claude-agent (owner request: softgels in stock, preorder off)`, each showing "Preorder enabled" set to off. `change_context` was empty afterward. Rows were read back and matched.

Restore path: remove the `preorder` key from rows 776, 777, 778, 779, 781 and 852 inside a `change_context` batch; the source default then applies again. A copy of the eight softgel rows as they were before the change is kept outside this repository.

## Source change

With six softgels in stock, two collection banners still announced "15% off Preorder" for the whole softgel line, because they appeared when any one softgel was a preorder.

- `lib/preorders.ts`: new `collectionPreorder()`. A shared notice above a collection is shown only while every product that can be ordered there is a preorder. Products that cannot be ordered do not decide it.
- `components/store/softgels.tsx` (`/softgels` hero) and `components/store/catalog.tsx` (`/shop?category=softgels` collection intro) use that rule. Each product still on preorder keeps the notice on its own card and product page.
- `tests/collection-preorder-notice-v1.cjs`, added to `scripts/release-check.mjs`: the helper, the real merged catalog with all eight on preorder, with the December 7 runtime state, and with all released, plus both components.

The Preorders page (`/presales`) lists only products that are still preorders and needed no change.

## Affected URLs

`/softgels`, `/shop?category=softgels`, `/`, `/presales`, `/build-a-pack`, `/api/store/state`, and the product pages `/product/softgel-methylene-blue-usp`, `/product/softgel-bionic-bpc-157-arginate-kpv-vitamin-e`, `/product/softgel-delta-pinealon-epithalon`, `/product/softgel-eraser-tesofensine`, `/product/softgel-lumen-ghk-cu-ahk-cu-astaxanthin-vitamin-e`, `/product/softgel-sculptor-atx-304`.

## Checks

- `npm run check:release`: TypeScript and 177 isolated suites passed (176 existing plus `collection-preorder-notice-v1.cjs`).
- `BIOMOD_DEPLOY=true npm run build`: the same gate passed again and the production build completed.
- Before the source change, read-only live checks after the runtime change: `/api/store/state` returned the six products at base price with no active preorder and "In stock", CHISEL and NEXUS still on preorder; the home page and `/softgels` cards showed the base price with Add to cart; the six product pages showed the base price and "In stock", with pack prices following the base price.

## Not verified, and open items

- The stock quantities on these rows (299 or 300) are the store's running numbers. They were not counted on the shelf for this release.
- No softgel has a COA linked; the admin Products screen shows "COA not attached" for all eight.
- Cart, checkout totals and the admin Products screen were not exercised on the live site (no purchase, no sign-in). They read the same merged catalog as the pages checked, which `preorder-pricing-v1.cjs` and the new suite cover.
- CHISEL, NEXUS and the ten sprays remain on preorder with a past estimate and still show "Awaiting confirmed dispatch date". Each needs an owner decision: a current estimate, or a release like this one.

## Deployment and observed result

- Source commit `738dc68` on `main`, pushed 2026-12-08T05:32:31Z. GitHub "Website consistency" check: success.
- Cloudflare Worker `biomod-peptides` version `5309e697-10f9-402e-b92f-d61bd408a33a`, deployed 2026-12-08T05:35:53Z (previous version `0e65f039-9ce2-4c86-9f40-07fe4eb9cc0b`).
- Live after deployment (read-only, `?measurement=off`, desktop and 375 px wide): the `/softgels` hero shows no preorder notice. The collection lists AZURE $110.00, BIONIC $189.00, DELTA $179.00, ERASER $179.00, LUMEN $227.00 and SCULPTOR $239.00 with Add to cart, and CHISEL and NEXUS each with their own preorder notice. No console errors and no horizontal overflow.
- `/shop?category=softgels`: the collection intro shows no preorder notice; two notices remain on the page, on the CHISEL and NEXUS cards.
- `/presales` lists CHISEL, NEXUS and the ten sprays only. LUMEN product page: $227.00, "In stock", Add to cart.
- `node scripts/change-history-import-v1.mjs --remote`: imported, 18 new provider evidence records, existing records preserved. Cloudflare account audit logs remain unavailable with the current login (known gap).
