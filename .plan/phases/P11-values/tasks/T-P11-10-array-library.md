---
id: T-P11-10
title: "`Array`: 18 members are opaque (`join`, `flatMap`, `findIndex`, `forEach`, `reverse`, …), and `new Array(n)`"
phase: P11
lane: lean
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P6-332]
human_gate: null
touches:
  - "lean/TsLean/Array.lean"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/translate/src/facade.ts"
  - "packages/front/test/array-library.test.ts"
  - "packages/front/test/fixtures/array-library/**"
  - "packages/translate/test/array-library.test.ts"
  - "packages/translate/test/fixtures/array-library/**"
  - "fixtures/README.md"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-10 — `Array`: 18 members are opaque (`join`, `flatMap`, `findIndex`, `forEach`, `reverse`, …), and `new Array(n)`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Every member that the value model can express has a definition.

## Why
22 of 49 are modelled.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.8 and appendix G
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `lean/TsLean/Array.lean`
- `packages/tsir/src/builtins/forms.ts`
- `packages/translate/src/facade.ts`

## Instructions
1. The callbacks get value, index and array, as in Node.
2. The red samples of T-P6-231 (`[...s]`) and T-P6-290 (a method called by a string key) are rows of this task.
3. `new Array(n).fill(v)` and `Array.from({ length: n }, f)`; a hole stays a permanent refusal.
4. `toSorted`, `with`, `findLast`, `at`; `sort` with a comparator that is no order: any permutation, stated.
5. `[...m]` over a map, a set and an iterator of them; array patterns over a text or a `Set`.

## Acceptance criteria
- [ ] the members equal Node; `join` of nested arrays and nils too
- [ ] `npx vitest run packages/front/test/array-library.test.ts packages/translate/test/array-library.test.ts` → exit 0, red before the change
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
