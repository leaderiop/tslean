---
id: T-P11-18
title: "`Object.keys(p)`, `{ ...d, ...o }`, object rest and `in` on a record that may have more keys than its type"
phase: P11
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P11-17, T-P6-360, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/lower/expr/object.ts"
  - "packages/front/src/lower/expr/spread-merge.ts"
  - "packages/front/src/lower/expr/lib-call.ts"
  - "packages/translate/src/expr/spread-merge.ts"
  - "packages/translate/src/expr/lib-call.ts"
  - "packages/translate/src/shapes.ts"
  - "lean/TsLean/Object.lean"
  - "packages/front/test/hidden-rest.test.ts"
  - "packages/front/test/fixtures/hidden-rest/**"
  - "packages/translate/test/hidden-rest.test.ts"
  - "packages/translate/test/fixtures/hidden-rest/**"
  - "fixtures/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-18 — `Object.keys(p)`, `{ ...d, ...o }`, object rest and `in` on a record that may have more keys than its type

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
These forms are accepted with an answer that is true of every value of the type.

## Why
35 declarations wait for them. An exact answer is false for a value with extra keys.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.5
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/ownership/exact.ts`
- `packages/front/src/lower/expr.ts`
- `packages/translate/src/expr.ts`
- `packages/translate/src/shapes.ts`
- `lean/TsLean/Object.lean`

## Instructions
1. The rest appears in the emitted type only where a function looks at keys.
2. A fresh literal is exact.
3. The order of the declared keys is not known for a value from outside.

## Acceptance criteria
- [ ] `Object.keys(p)` proves "contains the declared keys" and does not prove "equals" them; both rows are in the false-theorems suite
- [ ] in `{ ...d, ...o }` a field of `d` that is not in the type of `o` is not provably unchanged: a hidden key of `o` can replace it, also with another type; reading it is tested or faults
- [ ] `"z" in p` has no provable `false`, and `JSON.stringify(p)` and an object rest prove nothing exact
- [ ] `npx vitest run packages/front/test/hidden-rest.test.ts packages/translate/test/hidden-rest.test.ts` → exit 0, red before the change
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
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/spread-merge.ts`, `expr/lib-call.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/object.ts`, `expr/spread-merge.ts`, `expr/lib-call.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
