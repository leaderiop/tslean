---
id: T-P9-25
title: "`Math.floor(a / b)` and `Math.trunc(a / b)` on integers fault when the division is not exact"
phase: P9
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-332, T-P6-361]
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/front/src/lower/expr/math-call.ts"
  - "packages/front/src/lower/expr/binary.ts"
  - "packages/translate/src/facade.ts"
  - "packages/front/test/integer-division.test.ts"
  - "packages/front/test/fixtures/integer-division/**"
  - "packages/translate/test/integer-division.test.ts"
  - "packages/translate/test/fixtures/integer-division/**"
  - "fixtures/README.md"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-25 — `Math.floor(a / b)` and `Math.trunc(a / b)` on integers fault when the division is not exact

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The two idioms are integer division, before real doubles land.

## Why
`Math.floor(7 / 2)` is ordinary code. EL-COMP-006 §3.1 says that it is recognised; it is not (appendix H, row 16).

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 6.1 and appendix H
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/tsir/src/builtins/forms.ts`
- `packages/front/src/lower/expr.ts`
- `packages/translate/src/facade.ts`

## Instructions
1. Recognise the form, by the declaration of `Math`. Floor rounds down, trunc to zero: `-7 / 2` differs.
2. `b = 0` gives an infinity or NaN: a fault here. `0 / -5` is `-0`: also a fault where the sign can be seen.
3. For safe integers the double quotient can round up to an integer; find the range where floor of the double equals the integer quotient, prove it or test it at the edge, and fault outside.

## Acceptance criteria
- [ ] equal to Node on a grid with signs, zero and values near 2^53
- [ ] `npx vitest run packages/front/test/integer-division.test.ts packages/translate/test/integer-division.test.ts` → exit 0, red before the change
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
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/math-call.ts`, `expr/binary.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
