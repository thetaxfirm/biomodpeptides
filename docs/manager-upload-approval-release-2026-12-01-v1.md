# Manager approval for upload requests, December 1 2026 (v1)

Commit `6180c08` on `main`. Owner decision: the store manager runs lab reports and can approve upload requests without waiting for the owner.

## What changed

- On a lab report (COA) or product picture request that is waiting for the owner, a manager now sees "Approve and do it" and "Decline", and the approval is recorded under the manager's name.
- Requests of any other kind (wording, other) still need an owner.
- `docs/site-updates-lane-v1.md` records the rule. The COA rules there still decide what is published.

## Checks

- `npm run check:release`: TypeScript and 168 isolated suites passed after rebasing onto the newest `main`. `tests/site-updates-v1.cjs` covers manager approval of a lab report, refusal for another kind, and refusal for non-managers.
- GitHub "Website consistency" passed for `6180c08`. Home page 200; the request API refuses signed-out callers (403).

## Requests worked the same day

Five lab report requests from content staff were read against the COA rules. None was published:

- Four reports name a laboratory batch or lot that differs from the vial lot on the request. Each is waiting for the manager to confirm the batch belongs to that vial lot.
- One report matches the vial lot but records a failed identity result. It is waiting for the owner and will not be published as that product's report.

## Gaps

- The manager's Approve button was not exercised in a signed-in live session.
