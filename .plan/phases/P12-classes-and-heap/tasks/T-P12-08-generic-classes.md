---
id: T-P12-08
title: "Generic classes and generic bases"
phase: P12
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P12-05, T-P11-22]
human_gate: null
touches:
  - "packages/front/src/types/classes.ts"
  - "packages/front/src/mono.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/src/funs.ts"
  - "packages/front/test/generic-classes.test.ts"
  - "packages/front/test/fixtures/generic-classes/**"
  - "packages/translate/test/generic-classes.test.ts"
  - "packages/translate/test/fixtures/generic-classes/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P12-08 — Generic classes and generic bases

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
`class Box<T>` is one definition with a type variable.

## Why
107 declarations wait for it.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.3 and 4.4
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/types/classes.ts`
- `packages/front/src/mono.ts`
- `packages/translate/src/type-decls.ts`
- `packages/translate/src/funs.ts`

## Instructions
1. The fields take the variable; methods take the dictionary they need.
2. A subclass that fixes `T` is a case of the sum at that type.
3. A type name used at growing arguments is refused.

## Acceptance criteria
- [ ] `Box<number>` and `Box<string>` share one theorem
- [ ] `npx vitest run packages/front/test/generic-classes.test.ts packages/translate/test/generic-classes.test.ts` → exit 0, red before the change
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
