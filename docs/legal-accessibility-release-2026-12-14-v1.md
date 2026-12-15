# Legal and accessibility check: the policies name the seller, the policies are linked before payment, and the store works by keyboard and screen reader (v1)

Date: December 14, 2026 (evening Pacific; December 15 UTC). Author: Claude. The owner sent a short video that
lists a check to run on a website before it goes live (cookie consent, a refund policy, consent on every form,
accessibility, claims, business details, picture rights, the laws where the business operates) and wrote: "fix
biomodpro and trybiomod and mddeductions.com and tbi3.com. .fix them all". This is what the check found on
trybiomod.com and what was changed the same evening.

## What the check found

Read-only look at the live store before any change: 30 page loads at desktop and phone width with axe-core
4.11.4, a keyboard walk through the header, home page, product page, cart and checkout, and a read of every
form and policy page against what the code does.

- Cookies: a visitor who is not signed in gets none. The only outside host a page calls is the hosting
  company's page measurement, which sets no cookies; there is no advertising or tracking service. The store's
  own cookies (sign-in, shopping session, promo code) are essential ones. No cookie banner is needed, and none
  was added.
- A returns and refunds policy, a shipping policy and terms of sale exist. Nothing pointed a buyer to them at the
  moment of payment.
- The privacy policy did not say who runs the store or where, and left out things the store does: the fields the
  sign-up form asks for, Google sign-in, how marketing texts are sent and stopped, the tax details partners
  give, the customer contact list shared with Biomod's other store, and the page measurement the host runs. It
  said nothing on selling personal information or on how its changes are announced.
- Forms: sign-up, the first checkout screen, the contact form, the partner form and the cart's text offer took
  personal details with no link to the privacy policy. The cart's text offer did not say how often texts come.
- Keyboard and screen reader: the three home-page picture links had no name; two empty checkout states had no
  page heading; the offer bar moved with no way to pause it; the search box, the product picture links and the
  gallery button showed no focus ring; collection pages went from the page heading straight to third-level
  product names; the quality guide's example sat in a landmark inside the main landmark.
- The locations page said "Planned for 2026" for two stores, a date with two weeks left to run.

## Change

- Privacy policy (`/privacy-policy`): opens with the store's name and published address (taken from
  `lib/store-locations.ts`, so it follows that file) and "Updated December 15, 2026." It now covers the sign-up
  fields, Google sign-in, marketing texts ("Message frequency varies. Message and data rates may apply. Reply
  STOP to stop or HELP for help."), partners' tax details, the shared customer contact list (as
  `lib/shared-crm.ts` works), and the host's cookieless page measurement. It states "We do not sell your personal
  information, and we do not share it for advertising.", gives contact@trybiomod.com for requests, including a
  do-not-sell request, states the store is for adults 21 and older, and says a changed notice is posted on the
  page with a new date.
- Terms of sale (`/terms-of-sale`): links the shipping, returns and privacy policies and ends "Sold by BIOMOD,"
  with the published address and contact@trybiomod.com.
- Checkout: just above "Continue to secure payment", "Before you pay, read the returns & refunds, shipping and
  privacy policies.", each one a link.
- Forms: "How we use your details: privacy policy." on the sign-up form and the first checkout screen; a privacy
  line on the contact form; a privacy link on the partner form; on the cart's text offer, "Message frequency
  varies." and links to the terms and the privacy policy. The text offer's consent wording is recorded as
  `text-offer-v2` from here on, so a permission can be matched to the wording the buyer saw.
- Links inside those notes, the terms of sale and the news heading are underlined, so none relies on colour.
- Offer bar: a pause button ("Pause moving offers" / "Play moving offers"), remembered for the browser session.
  A visitor whose device asks for reduced motion gets a still bar and no button, as before.
- Focus rings on the search box, the product picture links and the gallery button. Names on the three home-page
  picture links. A page heading on the two empty checkout states. A "Products" heading for screen readers on
  collection pages, so the order is first, second, third level. The quality guide's example is a labelled group,
  no longer a landmark inside main.
- Locations: "Coming soon" and "Opening date to be announced." in place of "Planned for 2026".
- No migration. No price, stock, offer, product wording or email changed.

Files: app/layout.tsx, app/page.tsx, app/storefront-v40.css (new), components/store/account.tsx,
affiliate-onboarding.tsx, checkout-contact.tsx, checkout-contact.module.css, collections.tsx, content.tsx,
header.tsx, locations.tsx, promo-code.module.css, quality-guide.tsx, text-offer.tsx, lib/text-offer-wording.ts,
scripts/release-check.mjs.
Tests: tests/legal-accessibility-v1.cjs (new, in the gate), tests/admin-landing-v1.cjs (its loader now resolves
React for the header's new state).

## Verification

- `BIOMOD_DEPLOY=true npm run build` passed three times as the work went on: TypeScript and 187 isolated suites
  before the new guard joined the list, 188 with it, the last run on the final tree. The existing guards for
  wording and policies pass unchanged (`no-peptide-wording-v2`, `merchant-policies-v1`, `collections-v1`,
  `both-stores-rule-v1`).
- Commits on main: `4d2917a` (the main change), `5f1d4c0` (the shared contact list sentence), `777f73e` (heading
  order on collection pages, the quality guide's example), `f8d3229` (underlined links). Workers Builds deployed
  each: versions `9f449cc4-db6d-4aca-a8e5-1a6d1c7c4958` (December 15, 07:32 UTC),
  `95e42fee-db00-40f8-a573-ad52ee9914f5` (07:36), `f7890f92-6f74-4faf-840b-8e2f7e7b4fec` (07:51) and
  `03c7a9d0-b545-4805-99b1-7a66bd41c640` (07:55), after `a7d93f72-66f4-4e03-855c-a98f99559d45`. The GitHub
  release check passed on the last three; on the first it was cancelled when the second push arrived two minutes
  later.
- Live, read-only, with `?measurement=off`: `/privacy-policy` shows the new date, the address, the do-not-sell
  request line, "Message frequency varies" and the shared-list sentence; `/terms-of-sale` shows the "Sold by"
  line and the three policy links; the home page has the named picture links and the pause button; `/contact`
  has the privacy line; `/locations` says "Coming soon" twice and no longer "Planned for 2026"; the collection
  page for the growth hormone axis has "Products" between the page heading and the product names; the quality
  guide has no landmark inside main. The live stylesheets carry the focus rings, the pause button and the three
  underline rules, and the live checkout script carries the pay-step line and the sign-up line.
- Seen rendered in a local copy with two products in the cart, at desktop and phone width: the pay-step line
  above "Continue to secure payment" and the line under the contact fields, every link underlined, no sideways
  scroll. The local copy used placeholder sandbox payment settings in an ignored file, deleted before the gate
  ran.
- Live rescan after the last deployment, the same 30 page loads: no rule fails on any page, no page error, no
  cookie, one top heading on every page, no sideways scroll at desktop or phone width, and nothing cut off at a
  320-pixel width on the home and product pages. The rescan after the second deployment had already shown no
  failures and two advisories (the collection page's heading order and the quality guide's landmark); the third
  deployment settled both.
- Gap: the pay step and the sign-up form were not opened on the live store. Reaching the pay step there means
  submitting contact details, which a read-only check does not do; both lines were seen in the local copy and
  found in the published files.

## Left as it is

- Wording about products, prices, stock, offers, the sale-email box and every email the store sends.
- `tests/seo-v7.cjs` and `tests/research-faq-v1.cjs` fail when run on their own and are not in the gate's list.
  They failed the same way before this work and were not touched.
- Matters that only the owner can settle were put to him directly and are not recorded in this repository.

## Biomod Pro

Carried over: Biomod Pro store release v14 (`docs/biomodpro-store-v14.md` in that repository), published
December 15, 2026 (07:44 and 07:58 UTC) as Worker versions `6330710b-d52e-4bdd-ba36-e9357c7a0ec5` and
`f69effee-790f-4335-b580-9774629dbb94`. All four commits are merged there (`060e95b`, `eb61fa6`), there was no
database update, and that store's gate passes (TypeScript and 122 isolated suites; built store 17 passed, 0
failed, 7 not run there).

What a Biomod Pro buyer sees at biomodpro.com/checkout: the same line before payment and the same line under
the contact fields, pointing at Biomod Pro's own returns, shopping information and privacy pages, with
underlined links. The engine's "Contact us" and cart links, which led to pages that store does not have, now go
to its support page and its bag. That store does not serve this store's policy pages, home page or collection
pages, so `tests/legal-accessibility-v1.cjs` is on its list of suites that do not apply and its own checkout
guard holds the Pro side.

The shop site next to that store got the matching changes in its own code: its privacy policy brought in line
with how the store works (cookies, the sale-email list, no selling of personal information, a new date), the
returns heading, a readable product count on the format tabs, a named announcement region and a "Products"
heading for screen readers.

Checked live, look-only: Biomod Pro's shop pages, admin sign-in and store state answer as they did before,
payment is still live, and a rescan of its pages found no failures after the last fix. Its checkout was seen
rendered in a local copy at desktop and phone width, as this store's was.
