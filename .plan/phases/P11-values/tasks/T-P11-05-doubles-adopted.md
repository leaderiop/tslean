---
id: T-P11-05
title: "`number` is a double in the emitted Lean, and `frac` is gone"
phase: P11
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P11-04, T-P6-360]
human_gate: null
touches:
  - "lean/TsLean/Num.lean"
  - "lean/TsLean/Value.lean"
  - "lean/TsLean/Oracle.lean"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/expr/num.ts"
  - "packages/translate/src/expr/eq.ts"
  - "packages/translate/src/expr/rel.ts"
  - "packages/translate/src/expr/lit.ts"
  - "packages/translate/src/facade.ts"
  - "packages/front/test/doubles-adopted.test.ts"
  - "packages/front/test/fixtures/doubles-adopted/**"
  - "packages/translate/test/doubles-adopted.test.ts"
  - "packages/translate/test/fixtures/doubles-adopted/**"
  - "fixtures/README.md"
  - "packages/drt/src/compare.ts"
  - "spec/components/006-jsnum-semantics.md"
  - "lean/TsLeanCorpus/**"
  - "spec/README.md"
kpis: [TSL-C3, TSL-S3]
adrs: [ADR-EL-019]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-05 — `number` is a double in the emitted Lean, and `frac` is gone

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
`Math.floor(7 / 2)`, `0.1 + 0.2`, `-0` and values above 2^53 give Node's answer.

## Why
It removes the number cases of S6 at the root and makes every fraction usable.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.8
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `lean/TsLean/Num.lean`
- `lean/TsLean/Value.lean`
- `lean/TsLean/Oracle.lean`
- `packages/translate/src/codec.ts`
- `packages/translate/src/expr.ts`

## Instructions
1. Hold the hubs exclusively, and stop the waves that touch them for this merge.
2. The refusals of T-P6-293 for fractions and -0 are lifted, one by one, each with its row in the false-theorems suite.
3. The DRT compares bits.

## Acceptance criteria
- [ ] the DRT has no case "outside the model" for a finite number
- [ ] all corpus proofs close
- [ ] `npx vitest run packages/front/test/doubles-adopted.test.ts packages/translate/test/doubles-adopted.test.ts` → exit 0, red before the change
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
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/num.ts`, `expr/eq.ts`, `expr/rel.ts`, `expr/lit.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-30T01:43Z · obj-O1 · plan amendment (PROTOCOL §6.3, coordinator's decision)
- T-P6-680 gives a fraction its value and makes the DRT compare it, and T-P6-683 makes `-0` a value. What stays here is the arithmetic on fractions, whole numbers beyond 2^53 in arithmetic, and one carrier for all numbers if the trial of T-P11-04 passes.
