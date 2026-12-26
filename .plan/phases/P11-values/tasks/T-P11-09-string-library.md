---
id: T-P11-09
title: "`String`: 41 of 58 members are opaque, and most have a Lean definition already"
phase: P11
lane: lean
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P6-332]
human_gate: null
touches:
  - "lean/TsLean/String.lean"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/test/string-library.test.ts"
  - "packages/translate/test/fixtures/string-library/**"
  - "fixtures/README.md"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-09 — `String`: 41 of 58 members are opaque, and most have a Lean definition already

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Every member the standard fixes has a definition with lemmas.

## Why
`slice`, `indexOf`, `padStart`, `toUpperCase`: nothing can be proved about a function that uses them.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.8 and appendix G
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `lean/TsLean/String.lean`
- `packages/tsir/src/builtins/forms.ts`
- `packages/translate/src/facade.ts`

## Instructions
1. One commit per group: search, cut, pad, split and join, replace with a text.
2. Case conversion follows the Unicode tables, with their special cases; `localeCompare` and `normalize` are contracts until their data is chosen.
3. Indices follow the number model: NaN, negative, fractions.

## Acceptance criteria
- [ ] the members equal Node on generated texts with surrogates
- [ ] each has the lemmas its corpus use needs
- [ ] `npx vitest run packages/translate/test/string-library.test.ts` → exit 0, red before the change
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
