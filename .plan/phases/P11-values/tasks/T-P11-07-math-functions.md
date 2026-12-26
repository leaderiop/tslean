---
id: T-P11-07
title: "`Math`: 34 of 45 members are opaque or refused"
phase: P11
lane: lean
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P11-05]
human_gate: null
touches:
  - "lean/TsLean/Math.lean"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/test/math-functions.test.ts"
  - "packages/translate/test/fixtures/math-functions/**"
  - "fixtures/README.md"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-07 — `Math`: 34 of 45 members are opaque or refused

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Each member is exact, or has a contract that says what is known.

## Why
`sqrt` is exact in the standard. `sin`, `log` and `**` with fractions leave the last digit free.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.8
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `lean/TsLean/Math.lean`
- `packages/tsir/src/builtins/forms.ts`
- `packages/translate/src/facade.ts`

## Instructions
1. Exact: `sqrt`, `clz32`, `imul`, `fround`, `sign`, `cbrt` only if the standard fixes it, `hypot` likewise: read the text for each.
2. Free last digit: a relation with range, sign and special values; never an equation.
3. `Math.random`: any value in [0, 1), new at each call.

## Acceptance criteria
- [ ] no theorem fixes the last digit of `Math.sin(1)`
- [ ] `Math.random() === Math.random()` has no provable answer
- [ ] the same through a wrapper `r = () => Math.random()`
- [ ] `npx vitest run packages/translate/test/math-functions.test.ts` → exit 0, red before the change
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
