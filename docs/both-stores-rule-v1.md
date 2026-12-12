# Both-stores rule v1

Owner instruction, December 11, 2026, in his words: "I need to to always and forever whatever is updated on trybiomod.com, needs to be updated on biomodpro.com". The same day, about a reply desk fix that had gone to TryBiomod only: "biomodpro needs to be the same as trybiomod.com".

It applies to every contributor: Claude, Codex, other agents and people. It replaces the October 11, 2026 line that left BiomodPro out of scope.

## Why a change here does not reach Biomod Pro by itself

Biomod Pro's store (the admin at biomodpro.com/admin and the store behind it) runs this same engine. It is built from its own private repository, `thetaxfirm/biomodpro-store`, which merges this repository's `main` and publishes to its own Worker and database. Nothing copies a change across automatically. On December 11, 2026 that store was 16 updates behind, and a reply desk fix was reported as not needed on Biomod Pro although its admin has the same desk.

## What done means now

A change is complete when all of these are true:

1. It is live and verified on trybiomod.com, as [the website change rule](website-change-rule-v1.md) says.
2. The Biomod Pro store's `main` contains the same commit.
3. If the change alters anything the Biomod Pro store serves (admin screens, store and admin addresses, emails, scheduled jobs, database), the Biomod Pro store is published and checked live.
4. Both records are written: the `## Biomod Pro` section in the release log here, and the release record in the Biomod Pro store repository.

Do it in the same task. Do not ask the owner whether Biomod Pro should get it, and do not report "Biomod Pro does not need it" without checking the list under "What each store keeps as its own".

## Steps

1. Release here first.
2. In the Biomod Pro store repository run `node scripts/trybiomod-behind.mjs`. It lists every update that store lacks.
3. Follow "Carrying TryBiomod updates over" in that repository's `AGENTS.md`: merge, test gate, built-store check, database updates, publish, live check, release record. Publish only to Biomod Pro's own Worker and database.
4. Compare the two live sites on the thing you changed. They should answer the same way.
5. Write the `## Biomod Pro` section in the release log here.

## The release log section

Every dated record in `docs/` from December 12, 2026 on (`<name>-YYYY-MM-DD-vN.md`) has a `## Biomod Pro` section. Its first line starts with one of:

- `Carried over:` the same change is on Biomod Pro. Name the Biomod Pro release record.
- `Does not apply:` say why. Good reasons: the change is TryBiomod's own products, prices, stock, pictures, lab reports or search listing, or it is wording Biomod Pro deliberately does not use.
- `Waiting:` say what blocks it and that the owner was told the same day.

`tests/both-stores-rule-v1.cjs` checks this in the release gate.

## What each store keeps as its own

These are owner decisions. Carrying a change over never changes them, and they change only on his word:

- Products, prices and stock.
- Pack savings and checkout wording.
- Each store's name, addresses, pictures and wording rules. Biomod Pro's customer pages do not link to the research line.
- Whether Biomod Pro sells and whether search engines list it.
- Which addresses on biomodpro.com the store answers. Its shop pages are a separate site.
- Card processing accounts, keys and customer records. Never copy them between stores or into a repository.

A change here that would need a new public page, a new price or a new policy on Biomod Pro: carry the engine code over, leave the new part switched off there, and ask the owner once.

## If you cannot reach the Biomod Pro repository

Write `Waiting:` in the release log and tell the owner the same day. Do not mark the work complete.
