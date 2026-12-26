---
id: T-P11-23
title: "Types nested deeper than 32, numeric and symbol index signatures, callable objects"
phase: P11
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-332]
human_gate: null
touches:
  - "packages/front/src/nesting.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/translate/src/types.ts"
  - "packages/front/test/deep-and-indexed-types.test.ts"
  - "packages/front/test/fixtures/deep-and-indexed-types/**"
  - "packages/translate/test/deep-and-indexed-types.test.ts"
  - "packages/translate/test/fixtures/deep-and-indexed-types/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-23 — Types nested deeper than 32, numeric and symbol index signatures, callable objects

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The depth limit is gone or far away, and the remaining index and call signatures map.

## Why
105 declarations of qadi stop at the depth limit.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.4 Effect and 6.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/nesting.ts`
- `packages/front/src/types/map-type.ts`
- `packages/front/src/types/collect.ts`
- `packages/translate/src/types.ts`

## Instructions
1. Find what the limit protects (time, recursion between modules) and solve that.
2. A numeric index signature is a dictionary whose keys are canonical number texts.
3. A callable object is a record with a function; a constructor type waits for P12.
4. Template index signatures (`[k: `data-${string}`]: T`).

## Acceptance criteria
- [ ] the qadi types map; report how many declarations moved
- [ ] `npx vitest run packages/front/test/deep-and-indexed-types.test.ts packages/translate/test/deep-and-indexed-types.test.ts` → exit 0, red before the change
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
