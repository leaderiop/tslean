---
id: T-P6-326
title: "`// @ts-ignore` is read as a specification comment, and `(s.match(/a/g) ?? []).length` stops at a panic of the checker"
phase: P6
lane: front
status: in-progress
owner: wf196-impl-T-P6-326
claimed_at: 2026-12-26T17:04:10Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/specs.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/comments-and-checker-panic.test.ts"
  - "packages/front/test/fixtures/comments-and-checker-panic/**"
  - "fixtures/README.md"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/test/empty-tuple.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "packages/translate/test/comments-and-checker-panic.test.ts"
  - "packages/translate/test/fixtures/comments-and-checker-panic/**"
  - "packages/front/test/fixtures/panic/empties.ts"
  - ".reports/tsl/census/generality/**"
  - "packages/front/test/sibling-declarators.test.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/support/whole-stack.ts"
  - "packages/front/test/result-annotated-variant.test.ts"
  - "packages/translate/test/throw-values.test.ts"
  - "packages/translate/test/fixtures/throw-values/refused.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-421
---

# T-P6-326 — `// @ts-ignore` is read as a specification comment, and `(s.match(/a/g) ?? []).length` stops at a panic of the checker

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A comment that is no specification is ignored, and a panic of the checker is contained and worked around.

## Why
`// @ts-ignore` gives TSL-E260 or E261. The TypeScript 7 checker panics on `typeAt` for the empty array of the second form (E241).

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/front/src/specs.ts`
- `packages/front/src/tsapi.ts`

## Instructions
1. Only the documented specification tags are read. The use of `@ts-ignore` itself stays an assumption of the report.
2. For the panic: a minimal program, a check whether a newer checker has it, and the type taken from the enclosing expression meanwhile. File the panic upstream only if the owner agrees.

## Acceptance criteria
- [ ] both forms extract, and a misspelled specification tag still gives its message
- [ ] `npx vitest run packages/front/test/comments-and-checker-panic.test.ts` → exit 0, red before the change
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
