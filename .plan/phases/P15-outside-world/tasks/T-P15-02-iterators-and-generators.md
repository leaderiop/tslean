---
id: T-P15-02
title: "Iterator objects, `m.keys()`, `Iterable<T>`, generators and `for await`"
phase: P15
lane: translate
status: needs-human
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P14-06]
human_gate: H-21
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/value.ts"
  - "packages/front/src/lower/expr/lib-call.ts"
  - "packages/front/src/lower/expr/yield-star.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/translate/src/stmt.ts"
  - "lean/TsLean/Loop.lean"
  - "packages/front/test/iterators-and-generators.test.ts"
  - "packages/front/test/fixtures/iterators-and-generators/**"
  - "packages/translate/test/iterators-and-generators.test.ts"
  - "packages/translate/test/fixtures/iterators-and-generators/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P15-02 — Iterator objects, `m.keys()`, `Iterable<T>`, generators and `for await`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Iteration that is not over an array, a map, a set or a string works.

## Why
An iterator is read as a record with a symbol key today.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.4 Iterators
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/tsir/src/schema.ts`
- `packages/tsir/src/version.ts`
- `packages/tsir/src/value.ts`
- `packages/front/src/lower/expr.ts`
- `packages/front/src/lower/stmt.ts`

## Instructions
1. An iterator is a state with a step; a generator is that state made from its body.
2. `return` and `finally` when a loop leaves early.
3. Lazy helpers (`map`, `take`) and infinite generators.

## Acceptance criteria
- [ ] the generator rows of appendix C equal Node
- [ ] `npx vitest run packages/front/test/iterators-and-generators.test.ts packages/translate/test/iterators-and-generators.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Start condition
This task starts when the owner or a user asks for it (H-21). It is not picked up by itself.

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/lib-call.ts`, `expr/yield-star.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
