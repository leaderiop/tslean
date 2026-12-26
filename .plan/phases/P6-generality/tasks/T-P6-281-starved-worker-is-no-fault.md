---
id: T-P6-281
title: "The DRT gate reports a machine that gives the worker no processor time as a fault of the program: a false divergence"
phase: P6
lane: drt
status: in-progress
owner: wf190-impl-T-P6-281
claimed_at: 2026-12-26T07:35Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/drt/test/tsrunner.fixtures.ts"
  - "packages/drt/test/starved-worker.test.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/effect.ts"
  - "packages/drt/src/probe.ts"
  - "packages/drt/src/node-runtime.d.ts"
  - "packages/smt/src/replay-target.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/test/replay-rules.test.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/test/replay-target.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/010-smt-analyzer.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-407
---

# T-P6-281 — a starved worker is no fault of the module

> **Filed 2026-12-26 by the orchestrator**, from a red full check of `main` (25f579eb6, 05:54). A gate that reports a divergence where the translation is right.

## Goal
The runner blames a module for blocking its worker only when the module used the time.

## Why
Check-step 80 failed with

> DIVERGENCE v:apps/volume-quote.ts#bulkTotal [fault] flaky, 1 case(s), first #38: the module left a runner fault: "the module's own pending timer or request blocked the worker for more than 1100 ms while the runner waited for it after a call returned"

on a machine at a 1-minute load of 70 to 100. `bulkTotal` awaits and sets no timer. The replay (`--seed 1592606800 --cases 200 --only v:apps/volume-quote.ts#bulkTotal`) and the whole step, alone on the same commit, pass with 0 divergences.

`tsrunner.ts#armTimer` measures the settle (`settleMs + SETTLE_SLACK_MS`) and the call budget by a `setTimeout` of the parent, that is by the clock on the wall. A worker that the system does not schedule for that long looks the same as one whose module loops.

## Read first
- `packages/drt/src/tsrunner.ts`: `armTimer`, `fault`, `recordSettleFault`; the contract of `settleMs` in `RunnerOptions`
- `spec/components/009-drt-encoding.md`: what a timeout and a fault mean for a report

## Instructions
1. Red first: a worker that gets no processor time in the settle, and in a call (inject the clock and the reading; do not load the machine in a test).
2. When a deadline passes, ask how much processor time the worker used since the call or the settle started (`worker.cpuUsage()` is there in Node 26.13, which this machine runs; `package.json` admits Node from 22.12, so say what happens where it is missing). A worker that used the budget is at fault. One that did not gets more time.
3. A module can block without using the processor (`Atomics.wait`): keep a longer limit on the wall clock that ends every wait. Say in the report which of the two limits was reached; a run that ends at the second is a harness error, not a divergence of the module.
4. A DRT report stays deterministic: the texts do not hold a measured time.

## Acceptance criteria
- [ ] `npx vitest run packages/drt/test/tsrunner.test.ts` → exit 0, the new rows red before the fix
- [ ] A module that loops for ever and one whose timer blocks the worker are reported as before
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The limits of the test files (T-P6-282 is about when a run starts).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
