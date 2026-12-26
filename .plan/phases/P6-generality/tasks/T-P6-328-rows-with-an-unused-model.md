---
id: T-P6-328
title: "`Number.parseInt`, `Number.parseFloat` and `Map.has` are opaque, although Lean has their model"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/test/rows-with-an-unused-model.test.ts"
  - "packages/translate/test/fixtures/rows-with-an-unused-model/**"
  - "fixtures/README.md"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-328 — `Number.parseInt`, `Number.parseFloat` and `Map.has` are opaque, although Lean has their model

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The three use the existing definitions.

## Why
The row was not joined to the model, so nothing can be proved about a program that uses it, and the user learns it only during the proof.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.3 and 6.4
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/tsir/src/builtins/forms.ts`
- `packages/translate/src/facade.ts`

## Instructions
1. Join the rows. `Number.parseInt` is the same function as `parseInt`.
2. List every other catalogue row whose name has a definition in `lean/TsLean` and no form; join it or file it under P11's library tasks.

## Acceptance criteria
- [ ] a theorem about `m.has(k)` after `m.set(k, v)` is proved in a fixture
- [ ] `npx vitest run packages/translate/test/rows-with-an-unused-model.test.ts` → exit 0, red before the change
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
