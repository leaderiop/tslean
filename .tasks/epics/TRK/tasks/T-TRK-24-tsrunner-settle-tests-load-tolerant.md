---
id: T-TRK-24
title: "The drt tsrunner settle and timer-chain tests have load-tolerant bounds that still fail on a real regression"
phase: TRK
lane: drt
status: claimed
owner: impl-T-TRK-24
claimed_at: 2026-10-07T13:41:58Z
size: S
priority: normal
depends_on: [T-TRK-06]
human_gate: null
touches:
  - "packages/drt/test/tsrunner.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T24]
fulfils: []
relates: [T-TRK-22, T-TRK-23, T-RUN-08]
---

# T-TRK-24 — Load-tolerant bounds for the tsrunner settle tests

> **Filed 2026-10-06 under PROTOCOL §6.5**, a sibling of T-TRK-22 (which covers only `packages/smt/test/replay-inputs.test.ts`; amending it would add a second file and a second concern). **Checked first:** no open task touches `packages/drt/test/tsrunner.test.ts`; T-TRK-23 (done) fixed only `probe.test.ts`. `depends_on` mirrors T-TRK-22's order for tasks that edit test timeouts; T-RUN-05 is listed in case it edits drt tests (drop the edge in the claim if `rg` shows it does not).

## Goal
The settle and timer-chain tests of `packages/drt/test/tsrunner.test.ts` (for example "a leaky call that then exits the process") pass at a 1-minute load of 190 or more, and still fail when the runner's settle logic regresses.

## Why
They pass alone and fail under extreme load (seen by the T-RUN-04 reviewer at load 38 once, and at 190 or more by later runs): their wall-clock bounds assume an idle host. T21/T23 are the same class (a bound that is on a hang is fine; a bound that races the machine is a flake).

## Findings addressed
- T24 (new): closed in full.

## Decision
- D-01: a bound is on a hang, never a way to hide a wrong result (T-TRK-02's pitfall).

## Read first
`packages/drt/test/tsrunner.test.ts` (every `setTimeout`, `settleMs`, sleep or elapsed-time assertion), `packages/drt/src/tsrunner.ts` (the settle bound and its option), T-TRK-22 and T-TRK-23 handoffs (event-driven fix over window widening).

## Deliverables
- For each load-sensitive test, prefer making the wait event-driven or scale the test's own timers by one named constant (for example `LOAD_FACTOR`, derived from the 1-minute load average at test start or fixed and generous) applied to the runner's settle option AND to the test's sleeps together, so the relative ordering the test depends on is preserved; no blanket `retry`. List in the handoff each test changed and why.
- The assertions stay: a test that proves "the runner settles within the bound" still fails when the bound is shrunk.

## Interface
Test-only; no `packages/drt/src` change.

## Instructions
1. Run the file 5 times at idle and record `uptime`; run it under induced load (a few busy-loop children YOU start and kill by pid, to a load of at least 100 if the machine allows; never pkill) and identify the failing tests.
2. Apply the change; rerun at idle (5 times) and under the same load.
3. Mutation (must fail the affected tests): shrink the runner's settle bound in `src/tsrunner.ts` to 1 ms in the working tree (revert afterwards); also make the runner skip waiting for the timer chain.

## Tests replaced (deleted / moved)
- **New:** none. **Deleted:** none. **Kept:** every assertion unchanged.

## Acceptance criteria
- [ ] `pnpm vitest run packages/drt/test/tsrunner.test.ts` exit 0 at idle, 5 of 5 (cite `uptime`)
- [ ] same file exit 0 under the induced load, with the load recorded
- [ ] the shrunk-settle-bound mutation fails at least the settle tests (cite names), the unmutated tree passes
- [ ] `node scripts/check-plan.mjs` exit 0

## Pitfalls
- Widening a window alone moves the flake to a higher load; prefer event-driven or scaled waits.
- Do not kill by pattern; kill only the pids the test run started.

## Out of scope
- `packages/smt/test/replay-inputs.test.ts` (T-TRK-22), `probe.test.ts` (T-TRK-23), any `packages/drt/src` change.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
