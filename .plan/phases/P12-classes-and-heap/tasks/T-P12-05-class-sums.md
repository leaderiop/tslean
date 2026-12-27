---
id: T-P12-05
title: "Class tag, dispatch and `instanceof`: one sum per hierarchy, one dispatcher per method"
phase: P12
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P12-04, T-P11-15, T-P11-01, T-P6-361]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/value.ts"
  - "packages/front/src/types/classes.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/src/lower/expr/type-test.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/unions.ts"
  - "packages/front/test/class-sums.test.ts"
  - "packages/front/test/fixtures/class-sums/**"
  - "packages/translate/test/class-sums.test.ts"
  - "packages/translate/test/fixtures/class-sums/**"
  - "fixtures/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-021]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P12-05 — Class tag, dispatch and `instanceof`: one sum per hierarchy, one dispatcher per method

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Override, abstract methods, `super.m()` and `instanceof` give Node's answer.

## Why
107 declarations wait for it. Lean's `extends` would give the base method's answer: 1 where JavaScript says 2.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/tsir/src/schema.ts`
- `packages/tsir/src/version.ts`
- `packages/tsir/src/value.ts`
- `packages/front/src/types/classes.ts`
- `packages/front/src/lower/expr.ts`

## Instructions
1. The method receives the whole object, also in inherited code (D3).
2. The sum is complete only for classes with a private member; others need the case "other" or a refusal.
3. Try one zod hierarchy first and measure the build of the mutual block.
4. The report says "closed program": a class outside the project is not covered.
5. Unsound programs 14, 18, 20 and 21 become live rows.

## Acceptance criteria
- [ ] an override called from inherited code gives the derived answer
- [ ] the four programs fault or equal Node
- [ ] `npx vitest run packages/front/test/class-sums.test.ts packages/translate/test/class-sums.test.ts` → exit 0, red before the change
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
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/call.ts`, `expr/type-test.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
