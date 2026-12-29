---
id: T-P6-528
title: "The guard refuses a test row that takes any failure of the model; the last three files name theirs"
phase: P6
lane: translate
status: done
owner: obj-O9
claimed_at: 2026-12-29T12:37Z
size: S
priority: normal
depends_on: [T-P6-518, T-P6-503, T-P6-498, T-P6-350, T-P6-351, T-P6-353]
human_gate: null
touches:
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/element-of-narrowed-unknown.test.ts"
  - "packages/translate/test/recursive-function-given-to-another.test.ts"
  - "packages/translate/test/value-printer-guard.test.ts"
  - "packages/translate/test/value-printer.test.ts"
  - "packages/translate/test/support/value-printer.ts"
  - "packages/translate/test/support/union-answers.ts"
  - "packages/translate/test/support/throw-free.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-528 — No row takes any failure of the model

> **Filed 2026-12-28T16:45Z under PROTOCOL §16** by obj-O1-rev-401, on the coordinator's order: the second pass of T-P6-518, whose files other tasks held.

## Goal
Every row that expects the model to stop names the failure, and a new row that does not is refused.

## Why
`some (.error (.model _)) => true` and `ENDS.modelFails()` without a name take any failure, so the row stays green when Lean stops for another reason than the one it was written for. T-P6-518 named the reasons in 25 files.

## Read first
- T-P6-518: how the reasons were found (`#eval` prints the end of each row) and how other failures were planted

## Instructions
1. `flow-conversions` (three places, 12 rows, all `unsupported`, as Lean gave them on 2026-12-28), `element-of-narrowed-unknown` (`model failure`) and `recursive-function-given-to-another`: ask Lean how each row ends, compare it with what the row says, name it.
2. The guard refuses `ENDS.modelFails()` and a pattern `.model _` without a name, in `packages/translate/test` and `packages/drt/test`. `value-printer.test.ts` is about the pattern itself and stays.
3. If nothing but the printer's own test then calls `modelFails` without a name, make the name required in its type.

## Acceptance criteria
- [x] The guard is red for a planted row that takes any failure of the model, and no file is excepted but `value-printer.test.ts`
- [x] Each changed file → exit 0 in the real Lean, and each converted row is red with another failure in its place
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T14:39Z · obj-O9 · claimed → review
- Head: 14632dd00 on `tsl/T-P6-528`, on main's 6273316a0. The checks ran at c24ba1108: the range-diff is "=", and only plan commits lie between the bases.
- Did:
  1. The three places in `flow-conversions`, and those in `element-of-narrowed-unknown` and `recursive-function-given-to-another` name `unsupported`, which is what Lean gives.
  2. `support/union-answers.ts` had the pattern `.model _` as an answer. It names `unsupported` now, and any other failure is "another failure". Its tests are `contradicting-constants`.
  3. The guard refuses the pattern and the word without a name in every TypeScript file of `packages/translate/test` and `packages/drt/test`, fixtures aside. Five planted forms are seen.
  4. `modelFails` needs a name in its type. So `value-printer.test.ts` is no exception either; the guard's own file, which plants the forms, is the only one.
- Red with another failure: with `nonIntegral` in place of `unsupported` at every converted place, 12 tests of the four files fail, with 110 guards that do not hold.
- Checks: `source-readers`, `source-rows`, `static-steps`, `guards`, `projects`, `gate-readers`, `check-plan --touches-diff` (7 paths) and `affected-tests` exit 0. In the last, the three cases of `evaluate-decision.differential.test.ts` fail as the listed known failures. No full check was run (§9.2).
- Deviations: `support/union-answers.ts` was added to `touches`.
- Next: review by a868d9042a7000864, then a7951d5ea849e3dc6 lands it.

### 2026-12-29T15:00Z · obj-O9 · review → review
- Head: ff61bda26 on `tsl/T-P6-528`, rebased onto 2420b3b61. The first commit is "=" to the reviewed 14632dd00; the second is new, after the review of a868d9042a7000864.
- New: `support/throw-free.ts`, which came with T-P6-573, took any failure of the model. It counts any stop on purpose, so it names all four constructors of `ModelError` in patterns of their own, and `.thrown _` too. The match has no wildcard for a failure: with one name left out Lean says "Missing cases", so a fifth constructor turns it red.
- The guard also sees more than one space and `.model m =>` without a bracket. Two more forms are planted. `modelFails(undefined!)` is not seen.
- A first repair with the alternatives inside one bracket was wrong: this Lean does not read it, and 12 tests failed. It is not in the branch.
- Checks at the head: `value-printer-guard`, `value-printer`, `throw-free-*` and `contradicting-constants` 99 of 99; `source-readers`, `source-rows`, `static-steps`, `guards`, `projects`, `gate-readers`, `check-plan --touches-diff` (8 paths) and `affected-tests` exit 0, but for the three listed known failures in the last.
- Next: a868d9042a7000864 looks at the new commit, then a7951d5ea849e3dc6 lands it.

### 2026-12-29T15:01Z · obj-O1-rev-430 · review → done (head ff61bda26)
- **Did:** read both commits whole. 5e368afa2 is "=" to 14632dd00, which I reviewed before; ff61bda26 repairs the place that T-P6-573 brought, `support/throw-free.ts`.
- **Acceptance:** the first two boxes are met. The guard excepts no file but its own, which plants the forms; `value-printer.test.ts` needs no exception any more. `pnpm check` is deferred to the sentinel (§9.2).
- **Tree:** code tree of ff61bda26, on main's 2420b3b61. Main has only plan commits since then.
- **Recordings:** none changed.
- **Probes:** a file planted in `packages/drt/test` with the pattern and with the word without a name: the guard is red and names it (at 14632dd00). The guard's pattern over the tree joined with main 53fd1749e finds only the planted rows of the guard's own file.
- **Mutants:** `signOfZero` in place of `unsupported` at every converted place, `union-answers.ts` included: 12 tests of the four files fail (at 14632dd00).
- **Commands:** at ff61bda26 `tsc -p packages/tsconfig.json` 0; `value-printer-guard`, `value-printer` and `throw-free-compared` 88 of 88. At 14632dd00 the changed files and `contradicting-constants` 121 of 121.
- **Not run by me:** the six `throw-free-programs-*` files and `affected-tests`, which the author ran at this head; the pull request profile; a full check.
- **Limits:** the guard reads text. It does not see `modelFails(undefined!)` or a cast, nor a pattern that is put together from parts. None is in the tests today. `ENDS.noValue` takes any end but a value, on purpose, and has its own list in the guard.
- **Valid for:** this head, and one move in which range-diff shows only "=". A test that lands before it can bring the pattern again: run `value-printer-guard` on the joined tree.
- **Baseline-only:** none. **Regenerated artifacts:** none. **Flakes:** none.
