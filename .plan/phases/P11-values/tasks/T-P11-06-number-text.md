---
id: T-P11-06
title: "Number to text and back: `toString`, `toFixed`, `toPrecision`, radix, `parseFloat`, `Number(s)`"
phase: P11
lane: lean
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P11-05]
human_gate: null
touches:
  - "lean/TsLean/NumText.lean"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/test/number-text.test.ts"
  - "packages/translate/test/fixtures/number-text/**"
  - "fixtures/README.md"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-06 — Number to text and back: `toString`, `toFixed`, `toPrecision`, radix, `parseFloat`, `Number(s)`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The printed form of every double is the one of the standard.

## Why
The number cases of S6 were found here. The standard fixes the shortest text that reads back.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.8
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/tsir/src/builtins/forms.ts`
- `packages/translate/src/facade.ts`

## Instructions
1. Define the shortest digits as the standard does, and prove that reading gives the number back.
2. A radix other than 10 leaves the last digits to the engine for fractions: a contract.
3. The text of a `string | number` value, and a record field named `toString`, which is data and not the built-in.

## Acceptance criteria
- [ ] 10,000 doubles, among them the hard cases of the literature, equal Node
- [ ] `npx vitest run packages/translate/test/number-text.test.ts` → exit 0, red before the change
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
