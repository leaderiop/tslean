---
id: T-P11-28
title: "Function calls between modules that import each other, JSON imports and `declare`"
phase: P11
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-332]
human_gate: null
touches:
  - "packages/translate/src/program.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/project.ts"
  - "packages/front/test/cyclic-modules.test.ts"
  - "packages/front/test/fixtures/cyclic-modules/**"
  - "packages/translate/test/cyclic-modules.test.ts"
  - "packages/translate/test/fixtures/cyclic-modules/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-28 — Function calls between modules that import each other, JSON imports and `declare`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A cycle of modules becomes one Lean module; a JSON import is a constant.

## Why
Lean imports cannot be cyclic. Two-module cycles were not even measured.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.4 Modules
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/translate/src/program.ts`
- `packages/front/src/lower/module.ts`
- `packages/front/src/project.ts`

## Instructions
1. Merge the strongly connected components; names keep their module.
2. A top-level read of a module that has not run yet is a `ReferenceError`: refuse it.
3. The type of a JSON constant is its value's.

## Acceptance criteria
- [ ] two modules with mutual recursion equal Node
- [ ] `npx vitest run packages/front/test/cyclic-modules.test.ts packages/translate/test/cyclic-modules.test.ts` → exit 0, red before the change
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
