---
id: T-P11-12
title: "`toISOString`, `new Date(y, m, d)`, and local time and `Intl` as a named input with laws"
phase: P11
lane: lean
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-332, T-P6-361]
human_gate: null
touches:
  - "lean/TsLean/Lib/Date.lean"
  - "lean/TsLean/Lib/DateZone.lean"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/front/src/lower/expr/lib-call.ts"
  - "packages/front/src/lower/expr/lib-const.ts"
  - "packages/front/test/dates-as-text.test.ts"
  - "packages/front/test/fixtures/dates-as-text/**"
  - "packages/translate/test/dates-as-text.test.ts"
  - "packages/translate/test/fixtures/dates-as-text/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-12 — `toISOString`, `new Date(y, m, d)`, and local time and `Intl` as a named input with laws

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The text the standard fixes is computed; what the machine decides is an input with laws.

## Why
`toISOString` is fully determined; the refusal "may differ between two calls" is false. 28 declarations wait for local time and `Intl`.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.8
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/tsir/src/builtins/forms.ts`
- `packages/front/src/lower/expr.ts`

## Instructions
1. `toISOString`, `toJSON`, `Date.UTC`, `new Date(y, m, d)` through the zone of D-17.
2. `Intl` formatters are a function of a named host input, equal for equal options during one run; no text is invented.
3. `Date.now()` stays a fresh input (H-18).

## Acceptance criteria
- [ ] tempo's local-time functions depend on a named input in the report
- [ ] `toISOString` of an invalid date throws a `RangeError`
- [ ] `npx vitest run packages/front/test/dates-as-text.test.ts packages/translate/test/dates-as-text.test.ts` → exit 0, red before the change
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
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/lib-call.ts`, `expr/lib-const.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
