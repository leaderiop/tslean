---
id: T-P14-02
title: "A controlled scheduler that runs an async function in many orders"
phase: P14
lane: drt
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P12-10]
human_gate: null
touches:
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/scheduler.ts"
  - "packages/drt/test/scheduler-replay.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P14-02 — A controlled scheduler that runs an async function in many orders

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The DRT tests async code in the orders the event loop allows.

## Why
The model of yield points needs an oracle before it is built. fast-check has such a scheduler.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 3A option F
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/drt/src/tsrunner.ts`
- `packages/drt/src/run.ts`

## Instructions
1. Control the promises the program awaits, not Node's internals; list which orders cannot be made.
2. All orders for few parts, seeded samples for many; a failure prints its order and can be replayed.
3. The report has the label "tested by replay".

## Acceptance criteria
- [ ] the lost update of two counters is found
- [ ] one seed gives one order
- [ ] `npx vitest run packages/drt/test/scheduler-replay.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
