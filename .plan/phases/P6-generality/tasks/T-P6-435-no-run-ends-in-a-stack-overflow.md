---
id: T-P6-435
title: "Two programs that are not large end the run in a stack overflow: a constant whose value goes through 540 calls, and 1,000 function literals that each call the one before"
phase: P6
lane: translate
status: done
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
  - "packages/front/test/support/node-stubs.d.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/model-run/calls.ts"
  - "packages/translate/src/model-run/evaluation.ts"
  - "packages/translate/src/model-run/expr/array.ts"
  - "packages/translate/src/model-run/expr/assume-cast.ts"
  - "packages/translate/src/model-run/run.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/tsir/src/graph.ts"
  - "packages/tsir/src/shared-types.ts"
  - "packages/tsir/test/graph.test.ts"
  - "vitest.config.ts"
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
- [x] Tests, red before: each shape at a size that overflows today, in seconds; the last constant below the budget keeps its value, the first one past it is refused at its name, and the other declarations are emitted
- [x] The largest constant that is accepted elaborates in Lean
- [x] `node scripts/compare-outputs.mjs`: no program changed; `record-tsir.mjs --check` equal
- [x] Hand-applied mutants of each new branch are killed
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

### 2026-12-28T02:11Z · obj-O7 · claimed → review, head 7fdb9105d
Branch `tsl/T-P6-435-flat-walks`, four commits on T-P6-410 (cae98a7d3), which is on `tsl/train-second` at 246e88e77. It is rebased once more on the final head of that train. No reviewer is named yet.
- The evaluation of a constant, the walk over function literals, the marks of a ring of types and `stringBound` keep what waits in a list. The budget alone refuses a constant.
- A record read at two types is judged at each of them: the first form of the walk remembered it by its value only.
- Mutants, on the base before the rebase: 13, of them 10 killed, one by its time limit. The survivors: `smt-span` changes only the speed; `within-always` is a condition of main that moved; `isof-memo-by-value-only` cannot be reached, for a `false` ends the walk. One more, the memo without the type, is killed by a new row.
- On this head: 212 tests in `long-programs`, `constant-depth`, `mutation-convert`, `no-prototype` and `string-bound`, and 618 in the users of `foreign-writes.ts` and the constants. Typecheck, builtin ids, both import checks, front hygiene.
- Only on the old base 032ccb662: `record-tsir --check`, 441 recordings equal, and `compare-outputs`, 0 of 660 programs changed and one without an end on both sides. Both are run once more on the final head, so their criterion is open. Whole suites and a full check were not run.
- Found and not repaired here: two rings of 1,000 types still overflow the walks over pairs of types (`ownership/exact.ts`, `callback-arguments.ts#landings`, `wider-record.ts#widerRecordFlow`), and `external-reads.ts#sourcesOf` recurses. `functionOf` in `own-parameters.ts` is quadratic (1,000 aliases take 27 s), and so is `functionUses` for literals that call the one before (1,000 take 5 s).

### 2026-12-28T03:04Z · obj-O7 · approved at 7fdb9105d by ab8aa09ce4c03d8c2, no source change asked
- The review compared the old walks with the new ones: 95,000 types for `restMarks`, 1.5 million checks of values, 9,150 bodies for `stringBound`, 305 random programs. No difference.
- Its programs noticed one of three faults put into `foreign-writes.ts`. The tests of this repository notice each: without `#got(at)` in `#answersFrom`, without it in `#answersOfDecl`, and without the second turn of a loop (`reads-across-foreign-code`: 1, 1 and 7 of 492 rows red). No row was added.
- One more walk that still overflows, found by the review: `type-relations.ts#claimsTag` / `claimsRecordTag`, at 700 records read as 700 others; 500 pass. All that are left stand in one line under O7.
- Open: `record-tsir --check` and `compare-outputs` on the final head.

### 2026-12-28T05:12Z · obj-O7 · 3df666688 approved by ab8aa09ce4c03d8c2; head 938bac3f6
3df666688 repairs `walk-guard` and `spread-calls`, which were red on 7fdb9105d. After it come only the two commits of T-P6-410 for recorded programs (tests and recordings). Still open: `record-tsir --check` and `compare-outputs` on the final head of the train.

### 2026-12-28T13:40Z · obj-O7 · on the joint head, c8681b554
- One conflict, with T-P6-464 in `model-run/statements.ts`: its rule stays (anything but a throw of the program ends the run at once), and the finalizer runs with `yield*`.
- `constant-depth.test.ts` writes its number with the shared value printer (T-P6-427). The other four commits are unchanged.

**Runs of the four tasks together** (T-P6-410, 435, 476, 484: 25 commits, branch `tsl/O7-gate-1-on-main`). On 8a6f5ce17, over 56b120b04, the join of T-P6-467, 468, 464 and 434:
- `compare-outputs --base 56b120b04`: 0 of 703 programs changed (outcome 0, TSIR 0, Lean 0), 1 new; 2 have no end on both sides.
- Step 89, before and after: 27 of 27 properties PROVEN for semver, 82 of 82 for tempo. No declaration lost.
- 3,074 recorded solver scripts: no answer changed, at most 272 MB.
- Wide tests of the front end: 1,795 of 1,796. The red one, a row of `lower-panic-fixtures`, is red on 56b120b04 without these commits; its repair comes with that join.
- Tests of the translator, `drt`, `smt` and the five files of PROTOCOL §9.2: 2,184 passed.
On c8681b554, over 23a828521 (the same packages): `record-tsir --all` wrote one recording again (f66f3196…, a new sentence of T-P6-467 in the note of an assumption), and the quick checks are green.

### 2026-12-28T13:41Z · obj-O7-rev-421 · review → done
- Verdict: APPROVED, five commits, 3b05db3af to eaf74d9f7 on `tsl/O7-gate-1-on-main`. By `git range-diff` with the commits approved before (up to d84bcc3d3) four are equal, and 3b05db3af differs in the two places the entry above names.
- `model-run/statements.ts`, read again: what is not a throw of the program leaves the `try` at once, before the handler and the finalizer, as T-P6-464 wants it; every nested block, the finalizer too, runs with `yield*`, so the walk stays flat.
- `compare-outputs` ran for the four tasks together: 0 of 703 programs changed. Accepted for this task; it was not run for these five commits alone.
- Not run by me on this head: the tests, `record-tsir` and `compare-outputs`; the numbers are the author's, in the entry above. The base moves once more; the author repeats the quick checks and the gate runs the tests.
- `pnpm check` has not run on this branch; it is deferred to the sentinel (PROTOCOL §9.2).

### 2026-12-28T14:57Z · obj-O7 · on main cd8dcff73, be236f7a1
- The commits of this task are unchanged. The runs of the four tasks together on be236f7a1 are green; the numbers are in T-P6-410.
