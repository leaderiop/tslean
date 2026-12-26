---
id: T-P15-08
title: "Typed arrays, `Temporal`, the common well-known symbols, `extends Map`, CommonJS `export =`"
phase: P15
lane: lean
status: needs-human
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P14-06]
human_gate: H-21
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "lean/TsLean/Lib/Typed.lean"
  - "lean/TsLean/Lib/Temporal.lean"
  - "packages/front/test/remaining-library.test.ts"
  - "packages/front/test/fixtures/remaining-library/**"
  - "packages/translate/test/remaining-library.test.ts"
  - "packages/translate/test/fixtures/remaining-library/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P15-08 — Typed arrays, `Temporal`, the common well-known symbols, `extends Map`, CommonJS `export =`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The rest of the library that programs use has a model or a contract.

## Why
Typed arrays are 534 of the 852 refused members; most programs never use them.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 6.4
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/tsir/src/builtins/forms.ts`

## Instructions
1. Order by the application corpus; split into one task per area when it starts.
2. Views on one buffer share memory: they need the heap.
3. `SharedArrayBuffer` stays a permanent refusal.

## Acceptance criteria
- [ ] one area is done, the others are filed with their counts
- [ ] `npx vitest run packages/front/test/remaining-library.test.ts packages/translate/test/remaining-library.test.ts` → exit 0, red before the change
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
