---
id: T-P10-05
title: "`===` on objects gives an unknown answer, fresh for each comparison (D7)"
phase: P10
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P9-26, T-P10-01, T-P6-360, T-P6-361]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/value.ts"
  - "packages/front/src/ownership/identity.ts"
  - "packages/front/src/lower/expr/eq.ts"
  - "packages/translate/src/expr/eq.ts"
  - "packages/front/test/identity-unknown-bit.test.ts"
  - "packages/front/test/fixtures/identity-unknown-bit/**"
  - "packages/translate/test/identity-unknown-bit.test.ts"
  - "packages/translate/test/fixtures/identity-unknown-bit/**"
  - "fixtures/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-020]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P10-05 — `===` on objects gives an unknown answer, fresh for each comparison (D7)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A function that compares two objects is accepted, and nothing false can be proved about the comparison.

## Why
25 declarations wait for it. As a function of its operands the answer repeats S6: equal copies would give a provable `true`.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.1 D7, 4.2
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/tsir/src/schema.ts`
- `packages/tsir/src/version.ts`
- `packages/tsir/src/value.ts`
- `packages/front/src/ownership/identity.ts`
- `packages/front/src/lower/expr.ts`

## Instructions
1. The bit is new at each EXECUTION of a comparison, not one per place in the source: it is drawn from a threaded supply. A function that compares its arguments therefore is not a function of them alone; `o === o` on one name with no write between is `true`.
2. What is known is kept only for objects the function itself made: a new object is not an older one. Never answer from types: a `{ x: number }` and a `{ y: number }` can be one object `{ x, y }`.
3. A function that draws a bit has the carrier with state of T-P10-01, and so has every function that calls it, also when neither uses a cell (ADR-EL-020 section 1).
4. `includes(o)`, `indexOf(o)` and objects as `Map` keys stay refused until the heap.

## Acceptance criteria
- [ ] for `f(o, o)` and for two equal copies no theorem says `true` for the copies
- [ ] add the programs to the false-theorems suite
- [ ] `f(o, o) === f(o, copy)`, with `f = (a, b) => a === b`, has no provable answer; also in a loop and through a wrapper
- [ ] for `p: { x: number }` and `q: { y: number }` nothing says that `p === q` is `false`
- [ ] `npx vitest run packages/front/test/identity-unknown-bit.test.ts packages/translate/test/identity-unknown-bit.test.ts` → exit 0, red before the change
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
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/eq.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/eq.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
