---
id: T-P6-110
title: "A record handed to a function the caller supplies (`ps.filter(partFilter ?? …)`, `diffUnit(current, target)`) is refused `TSL-E309`: decide what may admit it"
phase: P6
lane: front
status: in-progress
owner: wf147-impl-T-P6-110
claimed_at: 2026-12-24T19:34Z
size: M
priority: normal
depends_on: [T-P6-91, T-P6-98]
human_gate: null
touches:
  - "packages/front/src/ownership/external.ts"
  - "packages/front/src/external-reads.ts"
  - "packages/front/src/ownership/integrate.ts"
  - "packages/front/src/extract.ts"
  - ".reports/tsl/census/qadi.json"
  - "fixtures/README.md"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "packages/front/test/effect-row-handoff.test.ts"
  - "packages/front/test/fixtures/effect-row-handoff/input.ts"
  - "packages/front/test/fixtures/externals-from-lowered-calls/input.ts"
  - "packages/front/test/fixtures/port-operation-contract/input.ts"
  - "packages/front/test/fixtures/rest-function-types/input.ts"
  - "packages/front/test/internal-error-sweep.test.ts"
  - "packages/front/test/mutation-ownership-params-external.test.ts"
  - "packages/front/test/nondeterministic-externals.test.ts"
  - "packages/translate/test/fixtures/callee-option-unwrap/refused.ts"
  - "packages/translate/test/fixtures/flow-conversions/input.ts"
  - "packages/translate/test/record-fn-field-error-type.test.ts"
  - "packages/translate/test/fixtures/record-fn-field-error-type/input.ts"
  - "packages/front/src/ownership/callers.ts"
  - "packages/front/test/supplied-function-hand-off.test.ts"
  - "packages/front/test/fixtures/supplied-function-hand-off/**"
  - "packages/front/test/external-and-callback-mutation.test.ts"
  - "packages/front/test/fixtures/external-and-callback-mutation/input.ts"
  - ".tasks/decisions/D-30-supplied-function-hand-off.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3, TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-379
---

# T-P6-110 — values handed to a supplied function

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf136-impl-T-P6-98` (review finding F2).

## Goal
A decided and tested rule for a function value of unknown body that is handed a record or a `Date`: admitted on a condition the program meets or the report states, or refused with the reason recorded.

## Why
R-External (spec 007 §9) refuses it `TSL-E309`, because the function could write what it is handed and the model would keep the old value. The refusal is sound: `mk(s).filter(f).map((p) => p.value)` does read each part again after `f`. Two tempo declarations need the form:
- `format`, once its earlier refusals are gone (T-P6-108, T-P6-109): `parts(…).filter(partFilter ?? (() => true))`. The function comes from the caller of an exported function. Probed on T-P6-98's branch: `ps.filter(f)`, `ps.filter(f ?? (() => true))`, the same through a `const`, `ps.filter((p) => f === undefined || f(p))` and `mk(s).filter(…)` over a fresh array are all `TSL-E309`; `readonly` fields do not help, since `readonly` is not a contract.
- `calendarDiff` (`src/diff.ts`, refused today): `diffUnit(current, target)` and `addUnit(current, -amount)`. It is not exported, and its two calls (in `diff`) pass functions of the program.

## Read first
- the head comment of `packages/front/src/ownership/external.ts`, spec 007 §9, `functionInputAssumptions` in `packages/front/src/external-reads.ts` (T-P6-91), T-P3-17, T-P6-72 (the ASSUMED contract of a port operation)

## Instructions
1. Decide the two cases apart, and record the decision before the code:
   - every function that can reach the parameter is in the program (`calendarDiff`): the bodies decide, with no assumption;
   - it comes from outside (`format`): a located reliance in the register ("writes nothing it is handed, keeps none of it"), as a port operation has, or the refusal stays. A reliance is a new trust in every theorem over the declaration, so it needs a decision record.
2. A function that keeps its argument and writes it later is as bad as one that writes it at once: test both.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] The decision is recorded and spec 007 §9 states it
- [ ] `npx vitest run packages/front/test/supplied-function-hand-off.test.ts` → exit 0: both shapes, a supplied function that writes and one that retains its argument
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- An external's contract (T-P3-17); whether a supplied function answers equal calls equally (T-P6-91).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
