---
id: T-P14-01
title: "Async forms that share no state: `return f()`, `Promise.all(xs.map(f))`, async lambdas, `Promise.resolve`, async methods"
phase: P14
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P12-10, T-P14-02, T-P6-360, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/adapters/async.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/src/lower/expr/lambda.ts"
  - "packages/translate/src/expr/call.ts"
  - "packages/translate/src/expr/lambda.ts"
  - "packages/front/test/safe-async-forms.test.ts"
  - "packages/front/test/fixtures/safe-async-forms/**"
  - "packages/translate/test/safe-async-forms.test.ts"
  - "packages/translate/test/fixtures/safe-async-forms/**"
  - "fixtures/README.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-022]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P14-01 — Async forms that share no state: `return f()`, `Promise.all(xs.map(f))`, async lambdas, `Promise.resolve`, async methods

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
An async form whose parts touch no shared mutable place is translated as sequential code.

## Why
102 declarations wait for it. Only the guard of T-P6-302 protects the reads across `await` today.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 3A and 5.1
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/adapters/async.ts`
- `packages/front/src/lower/expr.ts`
- `packages/translate/src/expr.ts`

## Instructions
1. Prove the separation: no part writes what another reads or writes, with the heap's footprint.
2. `Promise.all` of parts that throw: the first rejection in time wins, not in the list. State what is known.
3. The order of the parts' starts is fixed; the order of their ends is not.

## Acceptance criteria
- [ ] equal to Node under the controlled scheduler, in every order it tries
- [ ] `npx vitest run packages/front/test/safe-async-forms.test.ts packages/translate/test/safe-async-forms.test.ts` → exit 0, red before the change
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
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/call.ts`, `expr/lambda.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/call.ts`, `expr/lambda.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
