# Campaign attribution, December 8, 2026

Approved social links previously lost their campaign/post context on navigation and form submission. The new flow retains only approved labels for the current tab visit and saves those labels with successful business actions. No historical attribution is inferred or backfilled.

## Collection

- Campaign: `dec2026_audience_to_inquiry`; sources: LinkedIn, Facebook, Instagram; media: `organic_social`, `paid_social`.
- Content IDs are the eight approved `bm01` through `bm08` full slugs in `lib/campaign-attribution.ts`, plus `bm_paid_video_v1`. Every field is checked against this allowlist on the server. Extra fields, arbitrary values and expired timestamps are rejected.
- Browser storage contains only these labels and a landing timestamp. It has no visitor ID, raw URL, referrer, search term, ad click ID, product browsing history or personal field. A visit expires after 30 minutes without sliding extension; browser/tab storage failures degrade to unattributed.
- GPC, DNT, automated browsers and `?measurement=off` prevent browser capture. Campaign opt-out persists until this tab session ends. Request GPC/DNT headers also strip submitted attribution. This is distinct from the existing anonymous traffic measurement document-level opt-out.
- Labels travel through the central store API for email signup, contact, checkout contact, registration request and checkout. New orders store `marketingAttribution` atomically with the original order snapshot before payment handoff. Existing/resumed orders keep their original snapshot. Affiliate promo data and presale `campaignId` are untouched.
- Non-order conversions are stored after the business operation succeeds, using one SHA-256 internal key per kind and existing record/address/session. These are private deduplication keys, not anonymous visitor identifiers or cross-site hashes; they are never returned by the report. Attribution failures cannot undo a successful form or checkout. A fixed warning records failure without customer/error payloads.
- Email signup counts only a newly created subscription, not a resubscription. Honeypots count nothing. Checkout contacts count one saved checkpoint per existing session. Registration requests are provider-accepted requests, not verified accounts. Different stages must not be summed as unique leads.

## Reporting

`GET /api/metrics/campaign-report?days=1&timeZone=America%2FLos_Angeles` is protected by `reports:read`. Supported preset days are 1, 7, 14, 30 and 90; presets include today through the refresh instant, explicitly provisional. Custom complete dates use the existing `from`, `to`, `timeZone` contract. Default is 14 days in America/Los_Angeles.

The Campaign outcomes section appears below traffic/shopping diagnostics in the protected admin report. It supports refresh, period selection and an aggregate JSON download. Report errors clear totals and show unavailable, never zero.

Reports return only aggregate counts and fixed labels. They group orders by creation time and current evidence, separating live, sandbox and unknown environments. A confirmed payment requires a paid/labeling/shipped/delivered status plus nonempty payment and notification references. Internal test orders are excluded. Gross recorded amounts are not net revenue, profit or ROAS; refunds and ad spend are not reconciled. Paid status without evidence is shown separately. Client-provided tags do not prove a platform click or causal acquisition.

Migration `0048_campaign_attribution.sql` is additive and records collection start. Pre-release conversion attribution is unavailable; legacy orders remain unattributed. Business records and conversion labels are retained separately from the 90-day anonymous traffic aggregates. No customer records or provider credentials belong in this repository or release evidence.

## Release and rollback

Apply the additive migration through the existing production deployment workflow before this Worker revision. Preserve runtime settings and bindings. Run the full release gate and `BIOMOD_DEPLOY=true npm run build`, then review and verify the exact deployed commit. Live smoke checks are read-only: public privacy notice, unauthenticated report denial, and protected aggregate report only when an existing authorized session is available. Never submit a live form, create a test order or call a payment provider to verify attribution.

For rollback, restore the prior Worker/source revision through the normal deployment process. Keep the additive tables and stored order attributes; old code ignores them. Do not delete or rewrite conversion, customer or order records. Releasing this feature does not authorize ad spend, outreach or publication.

Focused fixtures cover visit retention/expiry/opt-outs, server validation, real form persistence, retry deduplication, new signup semantics, saved new orders and immutable resumed orders, exact paid evidence, sandbox/test exclusion, timezone boundaries and authorization before queries. Tests use only isolated SQLite and mocked external services.
