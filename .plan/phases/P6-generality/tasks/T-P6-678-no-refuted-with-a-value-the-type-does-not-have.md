---
id: T-P6-678
title: "`analyze` says REFUTED only with values that the declared type has: `1 | 2`, a template type"
phase: P6
lane: drt
status: claimed
owner: obj-O6
claimed_at: 2026-12-30T01:04Z
size: M
priority: critical-path
depends_on: [T-P6-648]
human_gate: null
touches:
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/tsir/src/declared-values.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/test/declared-values.test.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/context.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/test/missing-answers.test.ts"
  - "packages/front/src/types/declared-values.ts"
  - "packages/front/test/declared-values.test.ts"
  - "packages/smt/src/encode.ts"
  - "packages/smt/src/plan.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/src/solve.ts"
  - "packages/smt/test/declared-values.test.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/declared-values.test.ts"
  - "packages/cli/src/class-objects.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/pipeline/against-node.ts"
  - "packages/cli/src/lean-comparison.ts"
  - "packages/cli/test/lean-comparison.test.ts"
  - "packages/cli/test/analyze-declared-values.test.ts"
  - "packages/cli/test/fixtures/analyze-declared-values/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/010-smt-analyzer.md"
  - "spec/changes/CCR-EL-667.md"
  - "docs/cli.md"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/src/lower/module.ts"
  - "vitest.config.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: CCR-EL-667
---

# T-P6-678 — No REFUTED with a value that the type does not have

> **Filed 2026-12-30 under PROTOCOL §16** (O6) by obj-O6 on the coordinator's order. Found by obj-O1-rev-430 in the review of T-P6-648.

## Goal
Each value of a confirmed counterexample is one that TypeScript takes at its place. Where that cannot be read, the row is not decided and says why.

## Why
On main (6254d8b0f) `analyze` says REFUTED for

```ts
//@ ensures __result >= 1
export function f(n: 1 | 2): number { return n }
```

with `n: NaN`. The function is right: no caller can pass `NaN`. The same in a record field and in a list, and with `s: ""` for a parameter of the type `x${string}`. The TSIR says `num` and `str` for these types (T-P6-21, T-P0-74), and the analyzer does not know the narrower type. There is no false PROVEN: a theorem over all numbers holds for `1` and `2`.

## Instructions
1. Red first: a parameter, a record field, an element, a type argument, a parameter of a constructor (T-P6-648).
2. The front end says which values the type has where the TSIR drops it. The TSIR stays as it is.
3. The search is inside the type first, so that a real counterexample is found and not lost.
4. Where the type cannot be read, the answer is "not confirmed" with the reason, never REFUTED.
5. The same in `drt`: the values that it draws for such a parameter, and those of the inputs that the solver makes.
6. An object that a call makes counts only if the call keeps what the constructor or the static method requires. One whose `requires` was not read (`TSL-E261`; T-P6-681 reads it) is not called, and the report says so.
7. Say how many REFUTED rows of the recorded programs become something else.

## Acceptance criteria
- [ ] A row for each place of 1: a right function is not REFUTED, and a wrong one is, with a value of the type
- [ ] No row is REFUTED by a call that breaks a `requires` of a block directly above the function or the member, also inside another call and for the nearest object (any other place: T-P6-681)
- [ ] `drt` draws only values of the type, each of a small union
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
