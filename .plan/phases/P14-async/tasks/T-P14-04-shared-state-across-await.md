---
id: T-P14-04
title: "Emit yield points: caches, `race`, `new Promise`, `.then`, timers"
phase: P14
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P14-03, T-P12-03, T-P6-360, T-P6-361]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/value.ts"
  - "packages/front/src/adapters/async.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/src/lower/expr/yield-star.ts"
  - "packages/translate/src/expr/call.ts"
  - "packages/translate/src/expr/ext-call.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/front/test/shared-state-across-await.test.ts"
  - "packages/front/test/fixtures/shared-state-across-await/**"
  - "packages/translate/test/shared-state-across-await.test.ts"
  - "packages/translate/test/fixtures/shared-state-across-await/**"
  - "fixtures/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-022]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P14-04 — Emit yield points: caches, `race`, `new Promise`, `.then`, timers

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Async code with shared state is accepted.

## Why
106 declarations wait for it; without it the ceiling is 289.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 3A
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/tsir/src/schema.ts`
- `packages/tsir/src/version.ts`
- `packages/tsir/src/value.ts`
- `packages/front/src/adapters/async.ts`
- `packages/front/src/lower/expr.ts`

## Instructions
1. `race` and `any`: some part that settles first. Timers: "fires at some time", with no order between equal delays that the standard does not give.
2. `.then` chains are the same as `await`, with one more turn where Node has it.
3. Reports use four labels: proved for all runs, proved under a contract for the environment, checked in a bounded model, tested by replay.
4. It lifts the refusals of T-P6-302 for `await`.

## Acceptance criteria
- [ ] `race` and a shared cache equal Node in every tried order
- [ ] `npx vitest run packages/front/test/shared-state-across-await.test.ts packages/translate/test/shared-state-across-await.test.ts` → exit 0, red before the change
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
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/call.ts`, `expr/ext-call.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/call.ts`, `expr/yield-star.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
