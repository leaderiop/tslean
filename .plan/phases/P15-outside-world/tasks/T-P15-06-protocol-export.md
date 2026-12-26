---
id: T-P15-06
title: "Export an async model to Quint or Veil, for protocols between services"
phase: P15
lane: evidence
status: needs-human
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P14-03]
human_gate: H-21
touches:
  - "packages/cli/src/commands/export-protocol.ts"
  - "packages/cli/test/protocol-export.test.ts"
  - ".plan/reports/P15-protocols.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P15-06 — Export an async model to Quint or Veil, for protocols between services

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The state machine of an async module can be checked by a model checker.

## Why
TLA+ cannot make ts-lean cover more TypeScript, but it is the better tool for retries, leases and "does it finish". The model comes from the code, so it cannot drift.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 3A
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered


## Instructions
1. Veil runs in Lean 4 and accepts proofs on the standard axioms; compare both on one lease protocol first.
2. The result has the label "checked in a bounded model" unless Lean proved it.
3. A refinement proof from code to protocol is a later step, on demand.

## Acceptance criteria
- [ ] one protocol with a seeded race that the checker finds
- [ ] `npx vitest run packages/cli/test/protocol-export.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Start condition
This task starts when the owner or a user asks for it (H-21). It is not picked up by itself.

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
