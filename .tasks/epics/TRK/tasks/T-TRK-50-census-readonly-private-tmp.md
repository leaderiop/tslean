---
id: T-TRK-50
title: "`tests/tsl-census-readonly.test.ts` counts only the census runs it started: its children get a private temp root"
phase: TRK
lane: process
status: claimed
owner: wf133-impl-T-TRK-50
claimed_at: 2026-12-23T02:55Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "tests/tsl-census-readonly.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T47]
fulfils: []
relates: [T-TRK-16, T-TRK-29, T-TRK-49]
---

# T-TRK-50 — `tests/tsl-census-readonly.test.ts` counts only the census runs it started

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf131-rev-T-TRK-49` on `main`, from an unexpected failure in its §9 step 5 full check.

## Goal
The read-only census tests pass whatever other census runs are alive on the machine or in the same vitest run.

## Why
- The tests assert that no new `tsl-census-run-*` directory is in `os.tmpdir()` after a run (`leftoverRuns`, in `runCensus` and in the `measureQadiTimings` case). `tests/qadi-snapshot.test.ts` starts `scripts/tsl-census.mjs` in the same `TMPDIR`, in a parallel worker, so its live run directory is reported as a leftover.
- Seen in T-TRK-49's review: one full check failed on "no scratch directory left: expected [ 'tsl-census-run-bz89NS' ] to deeply equal []" in the `measureQadiTimings` case. The file passes alone.
- Reproduced: `npx vitest run tests/qadi-snapshot.test.ts` in the background and `npx vitest run tests/tsl-census-readonly.test.ts` started after a delay of 0 to 6 s (steps of 0.4 s) fails 6 of 16 times, at the delays from 0.4 s to 2.4 s.

## Findings addressed
- T47: closed in full.

## Decision
- D-01 (the programme keeps `pnpm check` a gate every task can rely on). The census itself is correct: the test observes a shared directory.

## Read first
- `tests/tsl-census-readonly.test.ts`; `createRun`, `sweepAbandonedRuns` and `removeRun` in `scripts/tsl-census.mjs`; `tests/qadi-snapshot.test.ts` (`runScript`, `interruptedRun`).

## Deliverables
- The children of `tests/tsl-census-readonly.test.ts` run with a `TMPDIR` inside the file's own scratch directory, and the leftover checks and the sweep case read that directory.

## Tests replaced (deleted / moved)
- **Changed:** the temp root of the four cases. Every assertion stays.
- **Deleted:** none.
- **Kept unchanged (regression guards):** `tests/qadi-snapshot.test.ts`.

## Acceptance criteria
- [ ] `npx vitest run tests/tsl-census-readonly.test.ts` → exit 0
- [ ] The staggered reproduction of *Why* → 0 failures of 16
- [ ] Mutation: `removeRun` does nothing → the leftover assertions fail
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- Do not drop or loosen the leftover assertions, and do not order the two files: both hide the defect.
- The sweep case plants its directories where the census looks: they move with the temp root.

## Out of scope
- `scripts/tsl-census.mjs`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
