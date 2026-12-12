# BIOMOD logo: the registered mark replaces TM (v1)

Date: December 11, 2026. Author: Claude (owner request).

## Change

Owner, December 11, 2026, with a picture of the home page: "biomod is registered not just trademarked anymore".
The home picture already showed the registered mark beside the name. The logo in the bar above it still showed
TM, and so did the footer, the admin frame and the picture used for link previews.

- New logo files in `public/brand/`: `logo-navy-registered-v41.svg`, `logo-white-registered-v41.svg` and the
  link-preview picture `logo-navy-registered-v41.png` (1320 x 381, the same layout as before: the logo 1200 px
  wide on white with 60 px of margin).
- The bp mark and the wordmark are the v36 drawing, unchanged character for character. Only the TM text element
  was replaced, by a drawn registered mark: a ring 60 units across on the 1720-unit drawing with the letter R
  inside, 12% of the letter height to the right of the "d" and its top 7% above the top of the "d". That is
  where the home picture has it, and it takes the room the TM took, so the logo's size on the page is the same.
- The mark is drawn as shapes, not typed as text. The TM was a text element that each device drew with its own
  font; the new files need no font and look the same everywhere.
- Where it shows: the header of every public page, the footer, the admin frame, the email-preferences page, the
  share picture on index pages, and the Organization logo and article picture in structured data.
- The v36 TM files stay in place so addresses that search engines and link previews already saved keep
  answering. Nothing on the site points at them.
- New gate suite `tests/registered-mark-v1.cjs` (listed in `scripts/release-check.mjs`): the logo files carry
  the drawn mark, no TM and no text element; the header, footer and email-preferences page use them; nothing
  under `app`, `components`, `lib` or `content` points at a TM logo file or puts TM after the BIOMOD name; the
  softgel line names keep their TM.

Left as they are, on purpose:

- "The Original RUO Softgel™" and "World’s First RUO Softgel™" keep TM. They are separate marks, and the owner's
  statement was about BIOMOD.
- Product pictures. The labels in them show the bp mark and the name with no TM or registered mark, so there was
  nothing to change. The master art files (`public/products/*-brand-v35.svg`, `-v37.svg`, `-v38.svg`) have a
  hidden title that reads "Biomod™"; pages serve the WebP pictures, which have no title, so no visitor sees it.
  Rewriting about 60 files of 2 MB each for a hidden title was not worth the weight in the repository.
- No sentence about the registration was added to any page.

Files: public/brand/logo-navy-registered-v41.svg, public/brand/logo-white-registered-v41.svg,
public/brand/logo-navy-registered-v41.png, components/store/header.tsx, components/store/content.tsx,
components/store/store-chrome.tsx, app/api/email-offer/unsubscribe/route.ts, lib/seo.ts,
scripts/release-check.mjs, tests/registered-mark-v1.cjs, tests/social-preview-v1.cjs,
tests/search-buy-intent-v1.cjs.

## Verification

- `npm run check:release`: TypeScript and 186 isolated suites pass, the new suite among them.
  `BIOMOD_DEPLOY=true npm run build` passes. Both were run again after the same evening's cart commit
  (`95b0b78`) landed on main underneath this one.
- The new suite was run with the header pointed back at the TM file: it stops with "header logo".
- Before publishing, the new files were drawn in Chrome beside the old ones at the sizes the site uses (header
  200 px and 151 px, footer 210 px) and the link-preview picture was measured: same canvas, same margins, the
  mark where the TM was.
- Live: commit `e80476c` was deployed by Workers Builds as version `580301ad-4136-47f1-b487-f60c61a5e14c`
  (December 12, 03:14 UTC); the GitHub "Website consistency" check passed. Read-only checks after it:
  - The 92 sitemap addresses and `/admin/login`, `/cart`, `/login`, `/register` all answer 200. All 96 name the
    registered header logo; the 95 with the store footer name the registered footer logo (the admin sign-in
    page has the plain frame); none names a TM logo file; none shows TM after the BIOMOD name.
  - The home page as search engines get it: `og:image` and `twitter:image` are the new picture (1320 x 381) and
    the Organization logo in structured data is the same file.
  - The three new files answer 200 with the right type and the committed bytes. The v36 files still answer 200.
  - `/api/email-offer/unsubscribe` with no token (read-only) answers 400 "Link not recognized" with the new
    logo. `/admin/login` shows it in the admin frame.
  - Opened in a browser at desktop width and at 375 px: the header shows the bp mark, the name and the
    registered mark; the footer shows the white version on plum.
- Change history: `node scripts/change-history-import-v1.mjs --remote` ran without error after the deploy.
- IndexNow: not run. No page text or address changed, only the logo files.
- Looked at again after the two later commits of the evening landed on main (`5f1def3`, `b771f77`): the home
  page still names the registered header and footer logos and no TM logo file, and the three new files answer
  200 with the committed bytes.
- Gap: the admin frame behind sign-in was not opened (no admin session is available to the agent); it is the
  same component and file as the sign-in page's frame, which was checked.

## Biomod Pro

Carried over: Biomod Pro store release v8 (`docs/biomodpro-store-v8.md` in `thetaxfirm/biomodpro-store`),
December 11, 2026. Merge `aa1df1d`, store main `66ca78a`, Worker version
`73450350-d236-4283-be7d-f94da9cda475` (December 12, 03:38 UTC).

- The same commit is in the Biomod Pro store's main. Its behind check no longer lists `e80476c`.
- Biomod Pro's own logo reads "biomodpro" and carries no TM and no registered mark, on its shop site and in
  its store, so nothing a visitor or staff member sees there changed. This was checked, not assumed: the shop
  site's source and the store's own pages were searched for TM and registered marks. The only ones are on the
  softgel line names, which keep TM on both stores. No mark was added to the Biomod Pro logo; whether it
  should carry one is the owner's decision.
- Settled by hand there: the store's own logo and name lines were kept (`components/store/store-chrome.tsx`,
  `lib/seo.ts`); TryBiomod's three logo files are not carried; `registered-mark-v1.cjs` is listed as not run
  there, because it reads those files.
- Fixed there on the way: the one engine page that shows a logo on Biomod Pro, the email-preferences page,
  named TryBiomod's logo file, which that store does not carry, so it showed a broken picture. It now shows
  Biomod Pro's logo and title. Two guards in that repository hold it.
- Gate there: TypeScript and 122 isolated suites; built-store check 17 pass, 0 fail, 7 not run there. Live,
  look-only: 24 addresses compared before and after. The shop home page, `/admin` and `/api/store/state`
  answer as before; the email-preferences page is the only answer that changed. The same page on
  trybiomod.com shows the registered-mark logo: each store shows its own.
