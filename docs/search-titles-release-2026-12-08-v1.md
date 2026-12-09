# Search titles and descriptions release, December 8, 2026 (v1)

Author: Claude (subagent for the owner), worktree `claude/ctr-titles-v1`. Owner request: raise Google click-through by fixing weak page titles and meta descriptions, publish live, no questions. Search Console was not available in this session, so the audit used the live pages. TryBiomod only; BiomodPro not edited.

## Audit of the live sitemap (92 URLs, before)

- 64 of 92 titles ran over 60 characters (up to 70), so Google cut them. Cause: every title but the home page ended in ` | Biomod Research Supply Company` (33 characters).
- Thin descriptions (72 to 100 characters): shipping, returns, terms, privacy, contact.
- `/testing` description led with "mismatches and missing documentation" (negative wording).
- FLUX description 159 characters with nested parentheses ("(NAD+ (Nicotinamide Adenine Dinucleotide))"); SCULPTOR and IGNITE also nested. NOCTIS listed no contents.
- Softgel titles named only the mark ("Buy CHISEL 60 caps Softgels"); KLOW and CJC-1295 No DAC lost words to the 70-character cap.
- No duplicate titles or descriptions; every page had one H1, a canonical and a description.

## Changes (source, not one-off overrides)

- `lib/seo-policy.ts`: new `titleBrand` (` | Biomod`), `titleLimit` (60) and `fullTitle()`. Product titles fit 60 characters with the suffix. Softgels now name their listed compound like sprays ("Buy CHISEL AOD 9604 RUO Softgels, 60 caps"); a blend too long keeps the mark ("Buy BIONIC RUO Softgels, 60 caps"). HEAT products are excluded from compound titles in code (name-only). Product descriptions flatten nested parentheses, try "Research use only." before dropping aliases, and stay within 155 characters. A lab supply sold singly says what it is.
- `pageRecords` rewritten for `/softgels`, `/locations`, `/contact`, `/testing`, `/shipping-policy`, `/returns-refunds`, `/terms-of-sale`, `/privacy-policy`. Wording taken from each page's own visible text.
- `lib/seo.ts`: uses `fullTitle()`; Open Graph and Twitter titles follow. The home title keeps the full company name (55 characters). The WebSite and Organization structured-data name is still "Biomod Research Supply Company", which Google shows as the site name.
- `lib/sitemap-lastmod.ts`: `siteLastmod` 2026-12-08 (every title changed).
- Tests: `search-buy-intent-v1` (60-character and 25-character bounds, 155-character snippets, softgel and KLOW titles, HEAT name-only, no nested parentheses), `social-preview-v1`, `collections-v1`, `compound-reference-v1`, `newsroom-v1` updated to the new suffix and limit.

Not changed: visible copy, headings, layout, colors, prices, product names in Product schema, press-release and collection summaries (also visible copy). `/news/guide-to-reading-coa` (156) and `/compounds/cjc-1295-no-dac` (156) descriptions were left one character over 155.

## Release evidence

- Source commit `080339e` on main (pushed `4b34c2d..080339e`, fast-forward).
- `npm run check:release`: TypeScript and 181 isolated suites passed. `tests/no-peptide-wording-v2.cjs` passed (92 titles and descriptions). `BIOMOD_DEPLOY=true npm run build`: exit 0. GitHub release-check: success.
- Non-gate tests `llms-indexnow-v1`, `product-search-peptide-v1`, `seo-v7` fail identically on main before this change (same assertion lines); not caused here.
- Workers Builds: success 2026-12-09 02:26:49 UTC; Worker version `11aee7be-e0a7-4f23-9bfe-4d65270c5168` at 100%.
- Live crawl after deploy: 92 of 92 sitemap URLs answer 200; title, description and og:title on all 92 match the source output; titles 28 to 60 characters; one H1 per page; sitemap lastmod 2026-12-08 on all 92; indexable pages still `index, follow`.
- IndexNow: 200 OK, 92 URLs submitted 2026-12-09 02:28 UTC.
- `node scripts/change-history-import-v1.mjs --remote`: imported.

## Changed titles and descriptions (beyond the suffix)

| Page | Title before | Title after | Description before | Description after |
| --- | --- | --- | --- | --- |
| `/softgels` | The Original RUO Softgel™ by BIOMOD | Biomod Research Supply Company (68) | The Original RUO Softgel™ Collection | Biomod (45) | unchanged | unchanged |
| `/locations` | BIOMOD Locations | Biomod Research Supply Company (49) | BIOMOD Stores: Las Vegas, St. George, El Paso | Biomod (54) | unchanged | unchanged |
| `/contact` | Contact BIOMOD | Biomod Research Supply Company (47) | Contact BIOMOD: Orders, COAs and Questions | Biomod (51) | Contact BIOMOD about product documentation, location details, existing orders and general questions. (100) | Contact BIOMOD at contact@trybiomod.com or by form about an order, the COA for the lot on your vial, store visiting details or general questions. (145) |
| `/testing` | Batch Documents and Certificates | Biomod Research Supply Company (65) | Batch Lab Reports and COAs by Lot | Biomod (42) | Search BIOMOD product lots and original certificates. Matching lots, mismatches and missing documentation are identified separately. (132) | Search the lot printed on your BIOMOD vial to open its batch record and original lab report: purity, measured content, report date and laboratory. (146) |
| `/shipping-policy` | Shipping Policy | Biomod Research Supply Company (48) | Shipping Policy: U.S. Delivery and Cutoff Times | Biomod (56) | BIOMOD U.S. shipping information, processing times and delivery support. (72) | BIOMOD ships within the U.S. In-stock weekday orders placed before 2 p.m. Pacific normally process the same business day. Rates show at checkout. (145) |
| `/returns-refunds` | Returns and Refunds | Biomod Research Supply Company (52) | Returns and Refunds: Damaged or Incorrect Items | Biomod (56) | How to contact BIOMOD about damaged, incorrect or missing items and request an order review. (92) | Received a damaged, incorrect or missing item? Contact BIOMOD within 48 hours of delivery with your order number and photos for an order review. (144) |
| `/terms-of-sale` | Terms of Sale | Biomod Research Supply Company (46) | Terms of Sale for Research Purchases | Biomod (45) | BIOMOD research purchasing terms, payment verification, order eligibility and policy references. (96) | Terms for buying from BIOMOD: buyers age 21 and older purchasing for laboratory research, payment verification, order acceptance and related policies. (150) |
| `/privacy-policy` | Privacy Policy | Biomod Research Supply Company (47) | Privacy Policy: How Your Store Data Is Used | Biomod (52) | How this BIOMOD storefront handles customer information, shopping sessions and privacy requests. (96) | How TryBiomod.com uses your account, order and delivery details, which providers process them, its essential cookies, and card entry on a hosted page. (150) |
| `/product/acetic-acid-solution-1` | Buy Acetic Acid Solution 1% | Biomod Research Supply Company (60) | Buy Acetic Acid Solution 1% | Biomod (36) | Buy Acetic Acid Solution 1%: batch records and U.S. shipping. For laboratory research only. (91) | Buy Acetic Acid Solution 1% from BIOMOD, a laboratory research supply with batch records and U.S. shipping. For laboratory research only. (137) |
| `/product/softgel-bionic-bpc-157-arginate-kpv-vitamin-e` | Buy BIONIC 60 caps Softgels | Biomod Research Supply Company (60) | Buy BIONIC RUO Softgels, 60 caps | Biomod (41) | Buy BIONIC 60 caps (BPC-157 Arginate + KPV + Vitamin E): single bottles or 3, 5 and 10-packs, batch records and U.S. shipping. For laboratory research only. (156) | Buy BIONIC 60 caps (BPC-157 Arginate + KPV + Vitamin E): single bottles or 3, 5 and 10-packs, batch records and U.S. shipping. Research use only. (145) |
| `/product/softgel-chisel-aod-9604` | Buy CHISEL 60 caps Softgels | Biomod Research Supply Company (60) | Buy CHISEL AOD 9604 RUO Softgels, 60 caps | Biomod (50) | unchanged | unchanged |
| `/product/cjc-1295-no-dac-10mg` | Buy CJC-1295 No DAC 10mg Vial | Biomod Research Supply Company (62) | Buy CJC-1295 No DAC 10mg Research Vial | Biomod (47) | unchanged | unchanged |
| `/product/softgel-delta-pinealon-epithalon` | Buy DELTA 30 caps Softgels | Biomod Research Supply Company (59) | Buy DELTA Pinealon + Epitalon RUO Softgels, 30 caps | Biomod (60) | unchanged | unchanged |
| `/product/softgel-eraser-tesofensine` | Buy ERASER 60 caps Softgels | Biomod Research Supply Company (60) | Buy ERASER Tesofensine RUO Softgels, 60 caps | Biomod (53) | unchanged | unchanged |
| `/product/flux-nad-spray` | Buy FLUX NAD+ 1000mg Spray | Biomod Research Supply Company (59) | Buy FLUX NAD+ 1000mg Spray | Biomod (35) | Buy FLUX 1000mg (NAD+ (Nicotinamide Adenine Dinucleotide)): single bottles or 3, 5 and 10-packs, batch records and U.S. shipping. For laboratory research only. (159) | Buy FLUX 1000mg (NAD+, Nicotinamide Adenine Dinucleotide): single bottles or 3, 5 and 10-packs, batch records and U.S. shipping. Research use only. (147) |
| `/product/ignite-pt-141-oxy-spray` | Buy IGNITE PT-141 + Oxy 35mg Spray | Biomod Research Supply Company (67) | Buy IGNITE PT-141 + Oxy 35mg Spray | Biomod (43) | Buy IGNITE 35mg (PT-141 + Oxy (oxytocin)): single bottles or 3, 5 and 10-packs, batch records and U.S. shipping. For laboratory research only. (142) | Buy IGNITE 35mg (PT-141 + Oxy, oxytocin): single bottles or 3, 5 and 10-packs, batch records and U.S. shipping. For laboratory research only. (141) |
| `/product/klow-spray` | Buy KLOW 140mg Spray | Biomod Research Supply Company (53) | Buy KLOW GHK-Cu + BPC-157 + KPV 140mg Spray | Biomod (52) | unchanged | unchanged |
| `/product/softgel-nexus-dihexa-j-147` | Buy NEXUS 30 caps Softgels | Biomod Research Supply Company (59) | Buy NEXUS Dihexa + J-147 RUO Softgels, 30 caps | Biomod (55) | unchanged | unchanged |
| `/product/noctis-blend-spray` | Buy NOCTIS 111mg Spray | Biomod Research Supply Company (55) | Buy NOCTIS 111mg Spray | Biomod (31) | Buy NOCTIS 111mg: single bottles or 3, 5 and 10-packs, batch records and U.S. shipping. For laboratory research only. (117) | Buy NOCTIS 111mg (Pinealon + Selank + DSIP + Oxy + Melatonin): single bottles or 3, 5 and 10-packs, batch records and U.S. shipping. Research use only. (151) |
| `/product/softgel-sculptor-atx-304` | Buy SCULPTOR 60 caps Softgels | Biomod Research Supply Company (62) | Buy SCULPTOR O-304 RUO Softgels, 60 caps | Biomod (49) | Buy SCULPTOR 60 caps (O-304 (ATX-304)): single bottles or 3, 5 and 10-packs, batch records and U.S. shipping. For laboratory research only. (139) | Buy SCULPTOR 60 caps (O-304, ATX-304): single bottles or 3, 5 and 10-packs, batch records and U.S. shipping. For laboratory research only. (138) |
| `/product/thymosin-alpha-1-10mg` | Buy Thymosin Alpha-1 10mg Vial | Biomod Research Supply Company (63) | Buy Thymosin Alpha-1 10mg Research Vial | Biomod (48) | unchanged | unchanged |
The other 69 sitemap pages changed only the suffix (` | Biomod Research Supply Company` to ` | Biomod`); the home page is unchanged.

## Gaps

- Click-through effect needs Search Console (owner sign-in); compare CTR for these pages after about four weeks.
- Google may still rewrite some titles; that is its choice and not controllable.
