---
id: T-TRK-50
title: "`tests/tsl-census-readonly.test.ts` counts only the census runs it started: its children get a private temp root"
phase: TRK
lane: process
status: done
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
- [x] `npx vitest run tests/tsl-census-readonly.test.ts` → exit 0
- [x] The staggered reproduction of *Why* → 0 failures of 16
- [x] Mutation: `removeRun` does nothing → the leftover assertions fail
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- Do not drop or loosen the leftover assertions, and do not order the two files: both hide the defect.
- The sweep case plants its directories where the census looks: they move with the temp root.

## Out of scope
- `scripts/tsl-census.mjs`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T03:01Z · wf133-impl-T-TRK-50 · claimed → in-progress → review
- Did: `tests/tsl-census-readonly.test.ts` only. `runNode` starts every child with `TMPDIR` set to `<the file's scratch directory>/tmp`; `SCRATCH_BASE`, which `leftoverRuns` and the sweep case read, is that directory. Every assertion is unchanged. The `existsSync` guard of `leftoverRuns` and the sweep case's `mkdirSync` are gone: the directory is created when the file loads.
- Acceptance:
  - `npx vitest run tests/tsl-census-readonly.test.ts` → exit 0, 4 passed
  - Staggered reproduction of *Why* (16 runs, delays 0 to 6.0 s in steps of 0.4 s, `tests/qadi-snapshot.test.ts` in the background, same `TMPDIR`): before the change 5 failures of 16 (delays 0.4 to 2.0 s, "the run removed its scratch directory"); after it 0 of 16. `qadi-snapshot` passed 16 of 16 both times.
  - Mutation `removeRun` does nothing → exit 1, the 3 leftover assertions fail (hand-applied to `scripts/tsl-census.mjs`, reverted)
  - `pnpm check` exits 0 → deferred to §9 step 5 / the merge train (no §7 exception applies: one test file changed)
  - `node scripts/check-plan.mjs` → exit 0, 786 tasks valid
- Cheap gates and pre-review gate: `npx vitest run tests/tsl-census-readonly.test.ts tests/qadi-snapshot.test.ts tests/vitest-projects.test.ts` → exit 0, 26 passed; `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-TRK-50` → exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → exit 0. No package is touched, and no generator or other check-step reads the changed file.
- Tree: 59741c6669883551e62f885a430cdcf9eeccd9ec (code commit 495e46bba); base 1b60b8611
- Baseline-only: not measured (no full check run)
- Probes (implementer mutations, 3 of 3 killed):
  - `TMPDIR: SCRATCH_BASE` removed from the child environment → the sweep case fails ("the killed run's directory is swept"), so the leftover checks cannot silently watch a directory no child uses
  - `SCRATCH_BASE = tmpdir()` again, with a shell loop creating and removing `tsl-census-run-*` in the shared temp root → the 3 leftover assertions fail; the final code under the same kind of loop → 4 passed
  - `removeRun` does nothing → see Acceptance
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this entry; 1-minute load average between 3.4 and 4.9 during the runs
- Deviations: none
- Open: none
- Next: T-TRK-EXIT waits on this task.

### 2026-12-23T03:07Z · wf133-rev-T-TRK-50 · review → review
- Verdict: approved (train)
- Did: PROTOCOL §9 steps 1 to 5, without the full check (§9.1). The diff is `tests/tsl-census-readonly.test.ts` and this file; the tracker diff against `main` is empty; every assertion is unchanged; `scripts/tsl-census.mjs` and `tests/qadi-snapshot.test.ts` are untouched.
- Acceptance (re-run by the reviewer):
  - `npx vitest run tests/tsl-census-readonly.test.ts` → exit 0, 4 passed
  - Staggered reproduction of *Why* (16 delays, 0 to 6.0 s): with `main`'s test file 4 failures of 16 (delays 0.4, 0.8, 1.2, 2.0 s); with the branch's 0 of 16. `qadi-snapshot` 0 failures of 16 both times
  - Mutation `removeRun` does nothing → exit 1, the 3 leftover assertions fail
  - `pnpm check` exits 0 → left to the merge train
  - `node scripts/check-plan.mjs` → exit 0, 787 tasks valid
- Probes: 7 of 7 mutations killed, no survivors, all reverted.
  - `scripts/tsl-census.mjs`: `removeRun` does nothing → 3 leftover assertions; no sweep in `createRun` → "the killed run's directory is swept"; the sweep ignores a live owner → "a live owner's directory is kept"; no grace for an ownerless directory → "a just-created directory [...] is kept"; no `removeRun` in the first of its two call sites → "no scratch directory left"
  - the test: `TMPDIR` dropped from the child environment, or set to another directory than the one watched → "the killed run's directory is swept"
  - A loop creating `tsl-census-run-*` directories in the shared temp root during a run of the branch's test → exit 0
- Pre-merge gate, rebased onto 2e09c1a9a: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-TRK-50` → exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → exit 0; `npx vitest run tests/tsl-census-readonly.test.ts tests/qadi-snapshot.test.ts` → exit 0, 19 passed; the 8 train-bounce guard files → exit 0, 312 passed. No package is touched.
- Tree: 0e4b8bcbf8648f38f382bafca973ba26a39e0bcd before this entry; base 2e09c1a9a
- Baseline-only: not measured (full check left to the train)
- Regenerated artifacts: none listed, none changed (R4 has nothing to re-run)
- Flakes: none; 1-minute load average 6 to 10 during the runs
- Deviations: none
- Open: none
- Next: the merge train runs the full check and merges.

train: ready

### 2026-12-23T05:03Z · wf133-train-1 · review → done
- full gate: train wf133-train-1, `TSL_CHECK_PROFILE=ci pnpm check` exit 0 on the stack top 7cb4a38a4 (T-TRK-50, T-P6-83 on `main` 8de90bad0): "run-check: all steps passed"; Test Files 1 failed | 636 passed, Tests 3 failed | 17814 passed: the 3 failures are the KNOWN-FAILURE baseline `tests/differential/evaluate-decision.differential.test.ts`; baseline-only: yes. 1-minute load 5.52 at start, 5.01 at the end.
- Acceptance: `pnpm check` exits 0 → ticked from that run.
- Rebase: no conflict. R4: no carried task lists a regenerated artifact, so nothing was re-run beyond the gate's own freshness steps.
- `main` moved during the gate to 18478ed95 by one plan commit (the T-P6-89 task file only): after the final rebase the tree outside `.plan` and `.tasks` is identical to the gated one, and `node scripts/check-plan.mjs` → exit 0.
