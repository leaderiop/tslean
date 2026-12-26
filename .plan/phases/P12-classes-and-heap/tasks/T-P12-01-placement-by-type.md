---
id: T-P12-01
title: "Which types live in the heap: decided for the whole program, with the line that caused it (D2)"
phase: P12
lane: front
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P10-06, T-P8-01]
human_gate: null
touches:
  - "packages/front/src/ownership/placement.ts"
  - "packages/front/src/ownership/integrate.ts"
  - "packages/front/test/placement-by-type.test.ts"
  - "packages/front/test/fixtures/placement-by-type/**"
  - "fixtures/README.md"
  - "spec/components/007-ownership-tier1.md"
  - ".plan/reports/P12-placement.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-020]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P12-01 — Which types live in the heap: decided for the whole program, with the line that caused it (D2)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Each object type is a value or an address, and the report says why.

## Why
Types that are assignable to each other share the choice, so one mutable use can pull many types in. That is the main risk of the heap.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.1 D2, 8.1
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/ownership/integrate.ts`

## Instructions
1. Count first: on the three libraries, the second corpus and qadi, how many types would move, and which line moves each. Publish it before anything is emitted.
2. If a single use moves more than a tenth of the types, propose a conversion at the border or a refusal of that use.
3. `readonly` never means "nobody writes".

## Acceptance criteria
- [ ] the count is published
- [ ] a pure library has no type in the heap
- [ ] `npx vitest run packages/front/test/placement-by-type.test.ts` → exit 0, red before the change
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

### 2026-12-26T16:39Z · wf196-impl-T-P8-01 · plan amendment (PROTOCOL §6.3)
- From the memo of T-P8-01 (`.plan/reports/P8-heap-memo.md`, on `main` when that task is done).
- Arrays, `Map`, `Set` and `Date` are object types too, and an array type is what spreads the most. Count them apart, and count how many can stay inside the object that holds them because no other name reaches them (memo section 5, rule 4).
