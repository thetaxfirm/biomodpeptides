# TryBiomod change rule

Owner instruction, October 11, 2026: every website change must be checked and updated across all affected surfaces, regardless of who makes it.

Read and follow [the release consistency rule](docs/website-change-rule-v1.md) before changing code, assets, catalog data, runtime settings or deployment configuration. This applies to Codex, Claude, other agents and human contributors. A change is not complete until its dependent surfaces are verified and the tested source is synced to shared GitHub main.

Fetch main first, preserve collaborator edits, and never force-push. Run `npm run check:release` and the production build. Record the commit, live deployment, affected URLs and verification gaps. Runtime/admin changes must be reconciled with their actual source of truth; never copy customer records or secrets into this public repository.

Owner instruction, December 11, 2026, in his words: "always and forever whatever is updated on trybiomod.com, needs to be updated on biomodpro.com". Biomod Pro's store runs this same engine from its own repository, so a change here reaches biomodpro.com only when someone carries it over. Do that in the same task, without being asked, as [the both-stores rule](docs/both-stores-rule-v1.md) says. A release that reaches TryBiomod only is not complete. Do not report that Biomod Pro does not need a change without checking that rule's list of what each store keeps as its own. This replaces the October 11 line that left Biomod Pro out of scope. `tests/both-stores-rule-v1.cjs` in the release gate holds this rule; change that test only when the owner asks.

Preserve product publication holds and original scientific identities. Tests use isolated fixtures and mocked providers, never real orders, payment attempts, emails or customer data.

Owner instruction, November 26, 2026: no "peptide" wording in visible copy, titles, descriptions or structured data (risk to card processing). `tests/no-peptide-wording-v2.cjs` in the release gate enforces it; change that test only when the owner asks. Off-site search work must be real and disclosed: no doorway or redirect sites, and no posts or reviews posing as independent customers.
