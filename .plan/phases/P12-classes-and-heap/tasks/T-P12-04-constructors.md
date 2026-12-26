---
id: T-P12-04
title: "Constructors, `super(…)`, parameter properties, optional fields and field initializers"
phase: P12
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P10-06, T-P11-01]
human_gate: null
touches:
  - "packages/front/src/types/classes.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/front/test/constructors.test.ts"
  - "packages/front/test/fixtures/constructors/**"
  - "packages/translate/test/constructors.test.ts"
  - "packages/translate/test/fixtures/constructors/**"
  - "fixtures/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-021]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P12-04 — Constructors, `super(…)`, parameter properties, optional fields and field initializers

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A constructor is plain data flow: a partial record that is filled.

## Why
108 declarations wait for it. An object under construction has no model today.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/types/classes.ts`
- `packages/front/src/lower/module.ts`
- `packages/translate/src/funs.ts`
- `packages/translate/src/type-decls.ts`

## Instructions
1. Order: base constructor, field initializers, parameter properties, body.
2. A read of a field not yet set is `undefined`, and a method called from a base constructor sees it.
3. A constructor that throws gives no object.

## Acceptance criteria
- [ ] C18, C32 to C37, C41 and C42 of appendix D equal Node
- [ ] `npx vitest run packages/front/test/constructors.test.ts packages/translate/test/constructors.test.ts` → exit 0, red before the change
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
