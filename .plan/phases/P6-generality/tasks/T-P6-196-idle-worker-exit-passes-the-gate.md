---
id: T-P6-196
title: "The DRT gate passes a module that exits its idle worker"
phase: P6
lane: drt
status: done
owner: wf168-impl-T-P6-196
claimed_at: 2026-12-25T09:34Z
size: S
priority: critical-path
depends_on: [T-P6-193]
human_gate: null
touches:
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-395
---

# T-P6-196 — The DRT gate passes a module that exits its idle worker

> **Filed 2026-12-25 by wf166-impl-T-P6-193** under PROTOCOL §6 step 5: found while looking for the cause of a "load flake" of `drt-gate.test.ts`.

## Goal
A module whose own timer ends the shared worker after its last case fails the DRT gate, whatever the time between the last reply and the final settle.

## Why
- EL-COMP-009 §8.3 says that "a module that exits or spins from a timer after its last case fails the gate in both isolations". For a shared (`per-module`) worker that holds only when the exit comes after the runner has sent the settle request.
- `runDrt` settles a module once its cases are finished, and they are finished only when the oracle has answered too. If the timer fires before that, the queue of the runner is empty, and `died()` in `packages/drt/src/tsrunner.ts` drops the worker and records nothing. The fault is lost, and the gate passes.
- Measured on 2026-12-25 at `dfc1d4ead`, load 70: `leakyExit` of `packages/cli/test/fixtures/analyze-faults/drt/settle.ts` (exit 10 ms after the call), shared worker, 3 cases, `timeoutMs` 5000. With `fake-oracle.mjs`: 3 of 4 runs fail as they must, 1 passes. With the same oracle answering 1 s late: 4 of 4 pass, with 0 faults.
- It was seen as one load flake of `drt-gate.test.ts` ("leakyExit (shared worker, 3 cases)", 2026-12-24). T-P6-193 made that row exit inside the settle by construction, so no row covers the idle death now.

## Read first
- `died`, `fault` and `settle` in `packages/drt/src/tsrunner.ts`, and the comment on `TsRunner.faults`
- D-06 Amendment A1; EL-COMP-009 §8.3 (the settle)
- `packages/drt/test/tsrunner.test.ts`, "a process.exit from a later timer after the return is not lost", which states today's behaviour: `faults()` is empty after an idle death

## Instructions
1. Record the death of an idle worker as a runner fault, placed after the last reply. A worker the runner stopped itself (`close`, a recycle, a timeout) leaves none.
2. Change the test that states the old behaviour, and say why in it.
3. Add the gate row: `leakyExit` in a shared worker with an oracle that answers late fails with one `fault` divergence.
4. Say in §8.3 that the death of an idle worker is the same fault; reserve the CCR in the claim commit.

## Acceptance criteria
- [x] The gate row of step 3 fails on `main` and passes on the branch
- [x] `npx vitest run packages/drt packages/cli/test/drt-gate.test.ts` → exit 0
- [x] The committed DRT report (`.reports/tsl/drt/pr.json`) is unchanged by the fix: check-step 80 → exit 0
- [x] `node scripts/check-plan.mjs` → exit 0
- [x] `pnpm check` exits 0 — deferred to the sentinel (§9.2)

## Pitfalls
- A call that runs while an earlier call's timer exits the worker is `runner: died` for that call, by design (D-06 A1). This task does not change that.

## Out of scope
- The settle bound, and per-call workers.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T09:39Z · wf168-impl-T-P6-196 · in-progress → review
- Did: `died()` in `packages/drt/src/tsrunner.ts` records the death of an idle worker as a runner fault after the last reply. It uses the text of a death in the settle (`recordSettleFault`, shared by both), because which of the two happens depends on when the oracle answers, and a report must not. The exit of a worker the runner stopped itself is of an older generation and records nothing. EL-COMP-009 §8.3 says so (revision 1.34, CCR-EL-395).
- Tests: the old test "a process.exit from a later timer …" now expects one fault and says why; three new runner tests (settle after an idle death, the bound of the log, no fault for `close`/recycle/timeout); one gate row, `leakyExit` with an oracle 1 s late. The row has one case: with more, the timer of one call can exit during the next, which is `runner: died` by design.
- Acceptance:
  - Gate row on the old `tsrunner.ts` (tests of the branch, `-t 'T-P6-196|later timer after the return|answers 1 s late'`) → exit 1, 3 failed: the gate row (`expected [] to deeply equal ['fault']`), the changed test, the settle test. With the fix → passes.
  - `npx vitest run --maxWorkers=4 packages/drt/test/{tsrunner,probe,run,effect,tsrunner.property,clock-reads}.test.ts packages/cli/test/{replay-target,drt-gate}.test.ts` → exit 0, 326 passed (load 69.5)
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` → exit 0; `.reports/tsl/drt/pr.json` not touched
  - `node scripts/check-plan.mjs` → exit 0; `--touches-diff T-P6-196` → exit 0, 6 paths, all inside
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `check-registries`, `check-links`, `check-ccr` → exit 0
- Mutations (7 of 7 killed; run before the rebase onto `main`, `tsrunner.ts` unchanged by it):
  - idle death not recorded → "a process.exit from a later timer …", "the settle after an idle death …"
  - bound of the log removed → "an idle death respects the bound of the fault log"
  - exit of a stopped worker accepted → "a worker the runner stops itself …" (and 8 more)
  - idle worker kept after its death → the three idle tests
  - fault placed on the next call → "the settle after an idle death …", F9 exit
  - settle fault not recorded → F9 exit, F9 spin, F6
  - every faulted call recorded → "a worker the runner stops itself …", F8
- Generators: none reads the changed files.
- Deviations: the whole `packages/drt` suite is the reviewer's (§9.2 rule 1), its box is unticked. `pnpm check exits 0`: deferred to the sentinel (§9.2). Step 80 passed against the pin; the report was not regenerated and compared byte for byte.
- Open: none.

### 2026-12-25T10:11Z · wf168-rev-T-P6-196 · review → done
- Verdict: approved. Merge under PROTOCOL §9.2 (D-29): no full check before the merge. baseline-only: yes (no failure in any run below).
- Diff: inside the touches on `main` (`--touches-diff` → exit 0), no tracker edit. `died()` is reached only by the current generation, so `close`, a recycle and a timeout record nothing; an `error` and the `exit` after it give one fault. The callers that slice `faults()` per call (`probe.ts`, the Effect probe) settle first and are unaffected.
- Added in review (a test row, §9.2 rule 2): "T-P6-196: every idle death is a fault of its own, with the text of the same death in the final settle". §8.3 promises the same text, and no test compared the two.
- Mutations of my own on `tsrunner.ts`: 9, all killed, two of them only by the added row:
  - a different text for the idle death; only the first idle death recorded → the added row (both survived before it)
  - fault placed at -1; the idle death dropped; recorded only after the second call → "a process.exit from a later timer …", the gate row or the settle row
  - `stop()` does not age the generation → "a worker the runner stops itself …"
  - wording of timeout and death swapped → the gate row and 7 more; bound off by one → "an idle death respects the bound …"; idle death counted in `restarts` → "a process.exit from a later timer …"
- Repeated runs: reviewer sampled 50 (policy 2026-11-30) of `tsrunner.test.ts -t 'T-P6-196|later timer after the return'` → 50 of 50 exit 0 (load 49); the gate row 16 of 16 (load 43).
- Rebased onto 0d743c9e9: one append-only conflict in `spec/README.md` with T-P6-185, both entries kept, mine is revision 1.400. No regenerated artifact is listed (R4: nothing to run).
- Pre-merge gate on the rebased tree:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/drt` → exit 0, 538 passed; `… packages/cli` → exit 0, 994 passed
  - check-steps 80, 86, 90 → exit 0. The PR report was regenerated to a scratch directory: byte for byte the committed `.reports/tsl/drt/pr.json` (closes deviation 4)
  - the static steps of §9.2 rule 3 → exit 3, all ok; the source guards → exit 0, 259 passed; the eight named cross-package files → exit 0, 312 passed
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-registries`, `check-links`, `check-ccr` → exit 0
- Full check: deferred to the sentinel (§9.2).
