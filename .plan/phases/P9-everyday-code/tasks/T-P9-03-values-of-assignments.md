---
id: T-P9-03
title: "`x++` and `x = e` used as values, the comma operator, `void`, `x == null` and `debugger`"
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
  - "packages/front/src/lower/expr/unary.ts"
  - "packages/front/src/lower/expr/binary.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/values-of-assignments.test.ts"
  - "packages/front/test/fixtures/values-of-assignments/**"
  - "packages/translate/test/values-of-assignments.test.ts"
  - "packages/translate/test/fixtures/values-of-assignments/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-03 — `x++` and `x = e` used as values, the comma operator, `void`, `x == null` and `debugger`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Small operators that ordinary code uses inside expressions extract.

## Why
`== null` coerces nothing: it is true for `null` and `undefined` only. The reason "coercion" does not hold.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.4 Syntax and 6.1
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/lower/expr.ts`
- `packages/front/src/lower/stmt.ts`

## Instructions
1. Evaluation order decides everything here: `a[i++] = i`, `f(x++, x)`, `(x = 1) + x`. Write the order rows first.
2. `x == null` and `!= null` test both nils; every other `==` that converts stays a permanent refusal.
3. `debugger` is a no-op.

## Acceptance criteria
- [ ] order rows equal Node
- [ ] `0 == ""` is still refused, with its reason
- [ ] `npx vitest run packages/front/test/values-of-assignments.test.ts packages/translate/test/values-of-assignments.test.ts` → exit 0, red before the change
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
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/unary.ts`, `expr/binary.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
