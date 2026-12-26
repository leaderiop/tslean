---
id: T-P9-15
title: "Two thrown types in one function, inferred by the tool, with one unknown case for external code"
phase: P9
lane: front
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P6-332, T-P6-322]
human_gate: null
touches:
  - "packages/front/src/throws.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/funs.ts"
  - "packages/front/test/union-of-thrown-types.test.ts"
  - "packages/front/test/fixtures/union-of-thrown-types/**"
  - "packages/translate/test/union-of-thrown-types.test.ts"
  - "packages/translate/test/fixtures/union-of-thrown-types/**"
  - "fixtures/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-15 — Two thrown types in one function, inferred by the tool, with one unknown case for external code

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Each function has the union of the types it can throw.

## Why
"No throw sum" no longer holds: the TSIR has unions.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.7
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/throws.ts`
- `packages/front/src/lower/stmt.ts`
- `packages/translate/src/stmt.ts`
- `packages/translate/src/funs.ts`

## Instructions
1. Compute the union over the call graph; recursion by a fixed point.
2. External code throws `unknown`.
3. `finally` with a `return` replaces the outcome, and a jump out of `finally` too.
4. Rejected: one universal thrown type for all functions, because every theorem would mention it.

## Acceptance criteria
- [ ] "validate, collect, throw" with two error classes equals Node
- [ ] a `return` in `finally` hides a throw as in Node
- [ ] `npx vitest run packages/front/test/union-of-thrown-types.test.ts packages/translate/test/union-of-thrown-types.test.ts` → exit 0, red before the change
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
