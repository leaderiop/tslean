---
id: T-P12-06
title: "Getters, setters, `accessor`, `#private`, static and mutable fields, `this` parameters, `bind` of a known method"
phase: P12
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P12-05, T-P12-03, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/types/classes.ts"
  - "packages/front/src/lower/expr/field.ts"
  - "packages/front/src/lower/expr/this.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/translate/src/funs.ts"
  - "packages/front/test/class-members.test.ts"
  - "packages/front/test/fixtures/class-members/**"
  - "packages/translate/test/class-members.test.ts"
  - "packages/translate/test/fixtures/class-members/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P12-06 — Getters, setters, `accessor`, `#private`, static and mutable fields, `this` parameters, `bind` of a known method

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The remaining members of a class work.

## Why
`#private` is refused although TypeScript `private` is accepted.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.4 Classes
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/types/classes.ts`
- `packages/front/src/lower/expr.ts`
- `packages/translate/src/funs.ts`

## Instructions
1. A getter is a call, with its throws; through a class type it is dispatched.
2. `#private` has a name of its own per class.
3. A static mutable field is a module cell.
4. `const m = o.m; m()` loses `this`: a `TypeError`, not the method's answer.
5. `call` and `apply` of a known function.

## Acceptance criteria
- [ ] the member rows of appendix D equal Node
- [ ] `npx vitest run packages/front/test/class-members.test.ts packages/translate/test/class-members.test.ts` → exit 0, red before the change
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

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/field.ts`, `expr/this.ts`, `expr/call.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
