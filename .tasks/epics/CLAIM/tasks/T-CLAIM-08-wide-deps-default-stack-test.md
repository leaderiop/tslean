---
id: T-CLAIM-08
title: "Pin theoremBoundaries against a spread of a 300,000-element deps list with a default-stack child test"
phase: CLAIM
lane: evidence
status: claimed
owner: impl-T-CLAIM-08
claimed_at: 2026-10-06T08:02Z
size: S
priority: normal
depends_on: [T-CLAIM-06]
human_gate: null
touches:
  - "packages/cli/test/report.test.ts"
  - "packages/cli/test/support/wide-child.ts"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: []
ccr: null
decision: [D-08, D-11]
findings: [C08.10]
fulfils: []
relates: [T-CLAIM-EXIT, T-CLAIM-03, T-CLAIM-05]
---

# T-CLAIM-08 — Pin theoremBoundaries against a spread of a 300,000-element deps list with a default-stack child test

> **Filed 2026-10-06** from the CLAIM exit report (`.tasks/reports/CLAIM-exit.md`, residual R2, branch `tsl/T-CLAIM-EXIT-claim-exit`). T-CLAIM-EXIT was in review when this was filed, so it was not amended: the CLAIM epic closes only when this task is `done` (see the epic README, "Known limits").

## Goal
A child process on node's default stack sends a 300,000-element `declarations[].deps` through `combineClaims` and neither throws nor crashes, and restoring `stack.push(...(deps.get(id) ?? []))` at `packages/cli/src/claims.ts:218` makes exactly that test fail.

## Why
The shipped code (`pushAll`) is correct, but the pin is missing: the restored spread survives all 16 child tests (T-CLAIM-05 round-4 review, CLAIM exit R2). A test-only task: no `claims.ts` edit.

## Findings addressed
- C08.10: closed in full by this task.

## Decision
- D-08: Decision 9 (the report is total on any width; F6 of T-CLAIM-05).
- D-11: no regenerated artifact is touched.

## Read first
- `packages/cli/test/report.test.ts:480-620` (F6 group, `wide-child.ts` use at `:568`), `packages/cli/test/support/wide-child.ts`.
- `packages/cli/src/claims.ts:200-230` (`theoremBoundaries`).

## Deliverables
- `packages/cli/test/support/wide-child.ts`: a wide `declarations[].deps` position (a declaration whose `deps` has 300,000 entries, existing and ghost ids).
- `packages/cli/test/report.test.ts`: one default-stack child case calling `combineClaims` (and `claimInvariants`) on it, asserting no `RangeError` and a located result.

## Instructions
1. Add the wide-deps world to the child helper, run in a child with the default stack (no `--stack-size`).
2. Mutation: restore the `push(...)` spread at `claims.ts:218` in a scratch copy, never in a shared tree; the new test must fail with `RangeError`, the existing 16 stay green.
3. Record the mutation and result in the handoff.

## Tests replaced (deleted / moved)
- **New at the interface:** the wide-deps child case in `report.test.ts`.
- **Deleted (waste once the interface tests exist):** none.
- **Kept unchanged (regression guards):** every existing `claims.test.ts` and `report.test.ts` case, the 16 default-stack child tests, `scripts/check-report-claims.mjs` on the corpus.

## Acceptance criteria
- [ ] `pnpm vitest run packages/cli/test/report.test.ts` exits 0 (confirm rule (d) of `tests/vitest-projects.test.ts`: the file already spawns).
- [ ] The restored-spread mutation is killed by the new test only.
- [ ] Mutation test: each new test is killed by the mutation it names (report killed/survivors).
- [ ] Gate: no scripts/**, vitest config or package.json is touched, so the cheap gate suffices; when the full `pnpm check` runs, expect exactly the 3 KNOWN-FAILURE lines of the evaluate-decision differential.
- [ ] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- The test must not write inside the repo tree (purity tests); use a temp dir under `TMPDIR`.
- Keep 300,000: a smaller list does not overflow the default stack.

## Out of scope
- Any change to `claims.ts` (the code is correct).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
