---
id: T-P11-20
title: "`any` that is only stored or passed is an opaque value (stage A)"
phase: P11
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-332, T-P6-331, T-P6-323, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/lower/expr/landing.ts"
  - "packages/translate/src/types.ts"
  - "packages/front/test/any-passed-on.test.ts"
  - "packages/front/test/fixtures/any-passed-on/**"
  - "packages/translate/test/any-passed-on.test.ts"
  - "packages/translate/test/fixtures/any-passed-on/**"
  - "fixtures/README.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-018]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-20 — `any` that is only stored or passed is an opaque value (stage A)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A function that never looks into its `any` value is accepted.

## Why
155 declarations wait for this with other causes. For an unused `any` the reason "carries no claim" does not hold.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.5 stage A
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/types/map-type.ts`
- `packages/front/src/lower/expr.ts`
- `packages/translate/src/types.ts`

## Instructions
1. Use the type of `unknown`. A read, a call, an operator or an assignment to a typed place is a use, and stays refused until P13.
2. An `any` that is assigned to a typed place claims the type: that is a use.
3. Appendix E's `any` rows say which are which.

## Acceptance criteria
- [ ] an `any` field that a function copies is accepted
- [ ] `const n: number = a` is refused
- [ ] `npx vitest run packages/front/test/any-passed-on.test.ts packages/translate/test/any-passed-on.test.ts` → exit 0, red before the change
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
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/landing.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
