---
id: T-P6-196
title: "The DRT gate passes a module that exits its idle worker"
phase: P6
lane: drt
status: in-progress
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
- [ ] The gate row of step 3 fails on `main` and passes on the branch
- [ ] `npx vitest run packages/drt packages/cli/test/drt-gate.test.ts` → exit 0
- [ ] The committed DRT report (`.reports/tsl/drt/pr.json`) is unchanged by the fix: check-step 80 → exit 0
- [ ] `node scripts/check-plan.mjs` → exit 0
- [ ] `pnpm check` exits 0

## Pitfalls
- A call that runs while an earlier call's timer exits the worker is `runner: died` for that call, by design (D-06 A1). This task does not change that.

## Out of scope
- The settle bound, and per-call workers.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
