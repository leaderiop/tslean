---
id: T-P9-24
title: "An unsupported expression without side effects becomes an unknown value of its type, not a fault"
phase: P9
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-319, T-P6-332, T-P6-360, T-P6-361]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/value.ts"
  - "packages/front/src/lower/expr/lower.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/front/test/holes.test.ts"
  - "packages/front/test/fixtures/holes/**"
  - "packages/translate/test/holes.test.ts"
  - "packages/translate/test/fixtures/holes/**"
  - "fixtures/README.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-24 — An unsupported expression without side effects becomes an unknown value of its type, not a fault

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A function with such a hole has theorems that do not depend on the hole, on every run.

## Why
The second half of report section 4.10: 27 of 114 refused values (24 %) have only such reasons (estimate). A fault says nothing about a run that reaches it; a hole still says what does not depend on it.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.10
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/tsir/src/schema.ts`
- `packages/tsir/src/version.ts`
- `packages/tsir/src/value.ts`
- `packages/front/src/lower/expr.ts`
- `packages/translate/src/expr.ts`

## Instructions
1. Only for expressions that write nothing, cannot throw and end. The analysis must prove that; else it stays a fault.
2. The value is new at each execution, so two holes, or one hole run twice, are not provably equal (the S6 trap).
3. The level stays L1 partial and outside the score (D6).

## Acceptance criteria
- [ ] `h() === h()` over a function with a hole has no provable answer, also through a wrapper
- [ ] an expression that may throw is not turned into a hole
- [ ] `npx vitest run packages/front/test/holes.test.ts packages/translate/test/holes.test.ts` → exit 0, red before the change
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
- `depends_on` += T-P6-360, T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/emit.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/lower.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
