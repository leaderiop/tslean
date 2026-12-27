---
id: T-P9-06
title: "A member of a string enum or a `const enum` is a value: `Color.Red`"
phase: P9
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-332, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/lower/expr/var.ts"
  - "packages/front/src/lower/expr/field.ts"
  - "packages/front/test/string-enum-members.test.ts"
  - "packages/front/test/fixtures/string-enum-members/**"
  - "packages/translate/test/string-enum-members.test.ts"
  - "packages/translate/test/fixtures/string-enum-members/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-06 — A member of a string enum or a `const enum` is a value: `Color.Red`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A string enum works as a type and as values.

## Why
Only the type exists today, so an enum cannot be used at all.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.4 Enums and 4.6
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/types/map-type.ts`
- `packages/front/src/lower/expr.ts`

## Instructions
1. A member is a constant with its text; the enum is the union of its members.
2. `Object.values(Color)` is the list in declaration order.
3. A `declare` enum has values only where the checker gives them.
4. A cast to a string enum is tested at the cast's use; a text that is no member faults.

## Acceptance criteria
- [ ] the forms equal Node, and a false member never gives an invented answer
- [ ] `npx vitest run packages/front/test/string-enum-members.test.ts packages/translate/test/string-enum-members.test.ts` → exit 0, red before the change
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
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/var.ts`, `expr/field.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
