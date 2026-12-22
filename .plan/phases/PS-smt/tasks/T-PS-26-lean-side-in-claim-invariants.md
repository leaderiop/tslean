---
id: T-PS-26
title: "claimInvariants refuses an smt-analyze/4 REFUTED or unconfirmed row whose Lean side (`lean`) is missing or malformed, so the ADR-EL-015 audit is enforced and not only measured"
phase: PS
lane: smt
status: in-progress
owner: wf122-impl-T-PS-26
claimed_at: 2026-12-22T03:09Z
size: S
priority: normal
depends_on: [T-PS-25]
human_gate: null
touches:
  - "packages/cli/src/claims.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/report.test.ts"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: []
ccr: null
---

# T-PS-26 — claimInvariants checks the Lean side of a counterexample row

> **Filed 2026-12-21 under PROTOCOL §6 step 5** by `wf121-impl-T-RUN-EXIT` on `main`, from a negative control of the T-RUN-EXIT audit. **Checked first:** no `claimed`, `in-progress` or `review` task lists any path in `touches`; T-P6-59 (`todo`) lists `packages/cli/src/**`, so whichever is claimed second waits (§3 rule 4). T-PS-EXIT (which accepts ADR-EL-015) depends on this task. It does not block T-RUN-EXIT: every report the CLI writes today carries the field (0 missing in the audit); only the check is missing.

## Goal
Spec 010 §7 says every REFUTED and unconfirmed row of an `smt-analyze/4` report carries `lean`, the `LeanReplay` of the reported attempt. `claimInvariants` reports a located violation when such a row (in `functions` or `bench.entries`) has no `lean`, or one that is not a well-formed `LeanReplay`: `agree`, `diverge` (`kind`, `ts`, `lean`), `outside` (`reason`), `harness` (`detail`) or `skipped` (a non-empty `reason`).

## Why (reproduced)
On `main` 2f82b02a8:

```sh
pnpm ts-lean analyze --bench --out .tmp/b.json
jq '(.. | objects | select(.verdict=="REFUTED")) |= del(.lean)' .tmp/b.json > .tmp/ctl.json
node --experimental-strip-types --input-type=module -e 'import {claimInvariants} from "./packages/cli/src/claims.ts"; import fs from "node:fs"; console.log(JSON.stringify(claimInvariants(JSON.parse(fs.readFileSync(".tmp/ctl.json","utf8")))))'
```

Observed: `[]`, for the bench, corpus and `--project` reports; also `[]` with `lean: {"k":"nonsense"}` (tried on the `--project` report). The corpus mode of `scripts/check-report-claims.mjs` (check-step 90) asks for `lean.k = agree` on the intended refutation, so the corpus gate would notice; a `--project` or `--bench` report has no such guard. A replay that silently stopped asking the Lean oracle would pass the report's own self-check.

## Read first
- `spec/components/010-*.md` §7 ("The report (`smt-analyze/4`)"); `packages/smt/src/replay-target.ts` `LeanReplay`
- `packages/cli/src/claims.ts` `replayStatusViolations`, `benchViolations`, the analyze-report row loop, and the `tsl-claims/0` check of `oracle[i].lean` (the shape test to reuse)
- T-PS-25 handoff: the judges check recorded facts, they do not authenticate them

## Deliverables
- `packages/cli/src/claims.ts`: one shape check of `lean`, used for function rows and bench entries.
- `packages/cli/test/claims.test.ts`: a missing `lean` and each malformed variant is a located violation; each well-formed variant is accepted. Fixture rows without `lean` (here and in `report.test.ts`) gain one.

## Instructions
1. Write the failing rows first, then the check.
2. If the spec allows a REFUTED or unconfirmed row without `lean` in some mode, stop and report it (§10): spec 010 §7 states no exception, and `--lean-replay off` records `skipped` with its reason.

## Acceptance criteria
- [ ] the probe above prints one violation per tampered row, naming the row; the untampered report prints `[]`
- [ ] `npx vitest run packages/cli` → exit 0
- [ ] `node scripts/check-report-claims.mjs` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- No format change: `smt-analyze/4` stays (D-10 §8).
- The Lean side never changes a level: this is a shape violation, not a re-judgement.

## Out of scope
- Authenticating the recorded facts (T-PS-25). The ADR-EL-015 flip (T-PS-EXIT).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
