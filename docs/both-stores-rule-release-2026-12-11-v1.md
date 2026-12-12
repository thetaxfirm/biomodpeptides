# Both-stores rule: whatever is updated on TryBiomod is updated on Biomod Pro (v1)

Date: December 11, 2026. Author: Claude (owner request).

## Change

Owner, December 11, 2026: "I need to to always and forever whatever is updated on trybiomod.com, needs to be
updated on biomodpro.com". Until today `AGENTS.md` and the website change rule said BiomodPro was out of scope,
so contributors left it alone: the Biomod Pro store had fallen 16 updates behind this repository, and the same
day's reply desk fix was reported as not needed there although its admin has the same desk.

- New rule: `docs/both-stores-rule-v1.md` (what done means, the steps, the release log section, what each store
  keeps as its own).
- `AGENTS.md`, `CLAUDE.md`, `README.md`, `docs/website-change-rule-v1.md` (scope line, definition of done, new
  step 6), `.github/pull_request_template.md` and `docs/site-updates-lane-v1.md` point to it. The line that left
  BiomodPro out of scope is removed.
- New gate suite `tests/both-stores-rule-v1.cjs` (listed in `scripts/release-check.mjs`): holds the rule text in
  those files, keeps the retired line out, and from December 12, 2026 requires a `## Biomod Pro` section in every
  dated record in `docs/`.

No page, price, product, stock, setting or database change on trybiomod.com.

## Verification

- `npm run check:release`: TypeScript and 184 isolated suites pass (183 before, plus the new suite).
  `BIOMOD_DEPLOY=true npm run build` passes.
- The new suite's own check was run against made-up records: a record with no section, a bare "not needed" and
  an answer placed under another heading are all refused; the three allowed answers pass; records dated before
  December 12, 2026 are left alone.
- Live: commit `b166b92` was deployed by Workers Builds as version `5e08e876-dbf8-4d1e-9760-bc7bc1271798`
  (December 12, 00:27 UTC); the GitHub "Website consistency" check passed. Read-only checks after it: the home
  page, `/shop` and `/api/store/state` answer 200, `/admin` goes to sign-in, and the reply desk file address
  answers 403 when signed out, the same on both stores.
- Gap: none for this change (rule files and one test).

## Biomod Pro

Carried over: Biomod Pro store release v5 (`docs/biomodpro-store-v5.md` in that repository). All 16 updates it
lacked, through `f6d6673`, were merged, tested (TypeScript and 121 isolated suites, then the built store: 17
passed, 0 failed) and published on December 11, 2026 as Worker version `3b5c76f4-696d-409d-a7d4-5d04be177f85`.
Checked live: biomodpro.com now answers the reply desk file address exactly as trybiomod.com does (403
"Customer request access required." when signed out; it was a 404 before), and its shop pages, admin sign-in and
store state answer as they did before. This rule's own commits are merged there too; they change nothing that
store serves.
