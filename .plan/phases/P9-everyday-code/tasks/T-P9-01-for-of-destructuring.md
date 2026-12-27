---
id: T-P9-01
title: "`for (const [k, v] of m)`, destructuring assignment and the swap `[a, b] = [b, a]`"
phase: P9
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-332, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/expr/lower.ts"
  - "packages/front/test/for-of-destructuring.test.ts"
  - "packages/front/test/fixtures/for-of-destructuring/**"
  - "packages/translate/test/for-of-destructuring.test.ts"
  - "packages/translate/test/fixtures/for-of-destructuring/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-01 — `for (const [k, v] of m)`, destructuring assignment and the swap `[a, b] = [b, a]`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Destructuring works in a loop head and in an assignment.

## Why
78 refused declarations wait for the everyday syntax; this is its most frequent form. The front end stops before it looks.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.4 Syntax
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/lower/stmt.ts`
- `packages/front/src/lower/expr.ts`

## Instructions
1. Loop heads over arrays, maps, sets and strings, with nested patterns, defaults and `const` or `let`.
2. Assignment patterns: the right side is evaluated first, then the targets from left to right, with their index expressions in order.

## Acceptance criteria
- [ ] the forms equal Node, also with a default that has an effect and with a swap of two elements of one array
- [ ] `npx vitest run packages/front/test/for-of-destructuring.test.ts packages/translate/test/for-of-destructuring.test.ts` → exit 0, red before the change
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
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/lower.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
