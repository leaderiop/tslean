---
id: T-P6-435
title: "Two programs that are not large end the run in a stack overflow: a constant whose value goes through 540 calls, and 1,000 function literals that each call the one before"
phase: P6
lane: translate
status: claimed
owner: obj-O7
claimed_at: 2026-12-27T21:55Z
size: M
priority: normal
depends_on: [T-P6-410]
human_gate: null
touches:
  - "packages/front/src/foreign-writes.ts"
  - "packages/front/test/long-programs.test.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/model-run/expr/branches.ts"
  - "packages/translate/src/model-run/expr/call.ts"
  - "packages/translate/src/model-run/expr/cond.ts"
  - "packages/translate/src/model-run/expr/eq.ts"
  - "packages/translate/src/model-run/expr/field.ts"
  - "packages/translate/src/model-run/expr/index-read.ts"
  - "packages/translate/src/model-run/expr/lib-call.ts"
  - "packages/translate/src/model-run/expr/logic.ts"
  - "packages/translate/src/model-run/expr/not.ts"
  - "packages/translate/src/model-run/expr/num.ts"
  - "packages/translate/src/model-run/expr/object.ts"
  - "packages/translate/src/model-run/expr/rel.ts"
  - "packages/translate/src/model-run/expr/spread-merge.ts"
  - "packages/translate/src/model-run/expr/spread-update.ts"
  - "packages/translate/src/model-run/expr/str-concat.ts"
  - "packages/translate/src/model-run/expr/type-test.ts"
  - "packages/translate/src/model-run/counters.ts"
  - "packages/translate/src/model-run/library/arrays.ts"
  - "packages/translate/src/model-run/library/call.ts"
  - "packages/translate/src/model-run/statements.ts"
  - "packages/translate/test/constant-depth.test.ts"
  - "packages/smt/src/encode.ts"
  - "packages/smt/test/string-bound.test.ts"
  - "packages/translate/src/model-run/claims.ts"
  - "packages/translate/src/model-run/expr/lambda.ts"
  - "packages/translate/src/model-run/expr/lib-const.ts"
  - "packages/translate/src/model-run/expr/lit.ts"
  - "packages/translate/src/model-run/expr/undecided.ts"
  - "packages/translate/src/model-run/expr/var.ts"
  - "packages/translate/src/model-run/library/table.ts"
  - "packages/front/test/support/program-worker.ts"
  - "packages/translate/test/support/translate-worker.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-435 — A program ends in a diagnostic, never in a stack overflow

> **Filed 2026-12-27T21:35Z under PROTOCOL §16** by obj-O7, on the coordinator's order, from T-P6-410.

## Goal
No walk of ours has a depth that grows with the program. Where the TypeScript checker or Lean recurses, the run ends in a diagnostic that names the declaration, and the other declarations are translated.

## Why
What T-P6-410 left. Each ends the whole run with `RangeError: Maximum call stack size exceeded`:

| Program | It works at | It breaks at | Where |
| --- | --- | --- | --- |
| `export const C = f0(1)`, where `f<i>` calls `f<i+1>` | 400 functions | 540 | our evaluator: `ev`, `unjudged` (`model-run/evaluation.ts`) and `callFunction` (`model-run/calls.ts`) use 9 frames for a call. The budget that should refuse first (`DEPTH_BUDGET` 5600 at 10 for a call) allows 560 calls. The budget stands for the depth of Lean's kernel. |
| function literals in one body, where `a<i>` calls `a<i-1>` | 240 | 1,000 | our walk: `#follow` and `#expr` of `foreign-writes.ts` |

Not measured yet: a ring of types where each has a function-typed member. `declarationMarks` (`convert.ts`, T-P6-382) reads one group of declarations that refer to each other to its depth.

## Instructions
1. The evaluator runs on a stack of its own, so the budget alone decides, and what is past it is refused `TSL-E502` at the constant.
2. The walk of `foreign-writes.ts` over the names of function values keeps a list of what is left to read, as `summary` does.
3. The same for the ring of types, if it fails.
4. Look for the depth at which the TypeScript checker and Lean give up on these shapes. What they cannot take is a diagnostic at the declaration.

## Acceptance criteria
- [ ] Tests, red before: each shape at a size that overflows today, in seconds; the last constant below the budget keeps its value, the first one past it is refused at its name, and the other declarations are emitted
- [ ] The largest constant that is accepted elaborates in Lean
- [ ] `node scripts/compare-outputs.mjs`: no program changed; `record-tsir.mjs --check` equal
- [ ] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A source nested deeper than 256 levels: refused TSL-E006.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T21:55Z · obj-O7 · claimed
- `touches` names only what no other owner holds. The evaluator also needs `evaluation.ts`, `run.ts`, `expr/assume-cast.ts` (T-P6-308), `calls.ts` (T-P6-350) and `expr/array.ts` (T-P6-426), all under `packages/translate/src/model-run/`. They are added by an amendment when those tasks have landed. `convert.ts` (T-P6-426) too, if a ring of types overflows.
- The branch stands on the second train and on T-P6-410, on which this task depends.

### 2026-12-27T23:55Z · obj-O7 · amended
- `touches` gains `packages/smt/src/encode.ts` and its test: `stringBound` took every path through a shared type, so `analyze` did not end on `shared-types/deep.ts` (on the coordinator's order). What `drt`, `verify` and `defaultOf` do on such a type is T-P6-448.
- It also gains the files of the evaluator that nobody else holds and the two workers of the tests. Those named in the entry before this one are still held by others.
