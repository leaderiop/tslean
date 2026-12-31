---
id: T-P6-741
title: "A definition with many different constants does not stop Lean's code generator: the text of a large literal stays under its recursion depth"
phase: P6
lane: translate
status: done
owner: obj-O6
claimed_at: "2026-12-31T02:16Z"
size: M
priority: critical-path
depends_on: [T-P6-722]
human_gate: null
touches:
  - "packages/translate/src/literal-size.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/expr/array.ts"
  - "packages/translate/src/expr/object.ts"
  - "packages/translate/src/expr/tuple.ts"
  - "packages/translate/src/model-run/questions.ts"
  - "packages/translate/test/**"
  - "lean/TsLean/List.lean"
  - "lean/TsLeanCorpus/**"
  - "tests/**"
  - "vitest.config.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - "fixtures/provenance/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null
---

# T-P6-741 — A large literal does not stop Lean's code generator

> **Filed 2026-12-30 under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order. Found by a4acaf9379d5cf3d7 (obj-O1). For obj-O6, after T-P6-722.

## Goal
A program with a large table builds, whatever the number of its constants, within the limits that Lean has anyway.

## Why
Lean's code generator stops with "maximum recursion depth has been reached" when one definition holds many different constants: about 1,550 different integers on main, about 1,250 different fractions after T-P6-680 (a flat list; found to within 50 by a4acaf9379d5cf3d7). A table in a module of a user can reach that. Then the whole project does not build, although we accepted the program. It is never a wrong value.

What a4acaf9379d5cf3d7 measured (Lean 4.34, a flat list in one definition): about 1,250 different fractions, 1,550 different integers or 2,550 different texts pass; 6,400 equal ones pass too. With a larger `maxRecDepth` a nested value fails with "maximum recursion depth reached in the code generator". For integers and texts it is older than T-P6-680.

The translator writes a long list in pieces of 256 (`TsLean.List.ofPieces`, T-P6-256), so the open case is probably a large nested record or tuple, or an argument of a call. Read, not tried. A generated value of 214 kB, a record with nested tuples and lists, failed even as a constant of its own.

Script: `/tmp/claude-1002/s/246516205687/scratchpad/definition-size/largest-list.mjs` (about 90 s). For the tests the value is divided by `@[noinline] def later {α : Type} (held : Unit → α) : α := held ()` after 256 constants (`value-printer.ts` on `tsl/O1-680-depth`, 37ea25a71); a proof about such a constant has to unfold it, which nobody has looked at.

## Instructions
1. Measure first, with the real translator: a list, a record, nested ones; texts, integers, fractions; in a constant of a module and inside a function. Give the size at which Lean stops for each. a4acaf9379d5cf3d7 has a script, and the same idea in a test on `tsl/O1-680-depth`.
2. Say how near the recorded programs and the fixture projects are to it (`scripts/lean-of-recordings.mjs` of T-P6-722 compiles them all).
3. The clean form: the emitted text does not reach the limit. Either the constants of a large literal stand in small definitions of their own, or the literal is written in parts. The theorems still hold by `rfl` or `simp`, as now. Not a refusal by size, and not a raised limit.
4. Small literals keep their text.
5. Take along (left by T-P6-683, found by its reviewer): the comment at the head of `packages/translate/test/support/value-printer.ts` says that `-0` and `0` have one term. Since T-P6-683 they have two; a missing key and one that holds `undefined` still have one.

## Acceptance criteria
- [x] The table of instruction 1, before and after
- [x] A row for each form over its old limit, compiled by Lean, with values that are those of Node; red before
- [x] A theorem about a large literal is proven as one about a small one is
- [x] The distance of the recorded programs to the limit is given
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T05:13Z · obj-O6 · claimed → review
- **Head:** the code is 6849e0390; the commit after it changes one comment of a test file. The base is `tsl/T-P6-731-join` (44e4ef87c), so T-P6-740, T-P6-751 and T-P6-731 come first.
- **Cause:** Lean's code generator recurses over the values that one definition allocates. A long flat list is cut already (T-P6-256); a record of records, a record of lists and a tuple were not.
- **Change:** where the literals of one declaration weigh more than 600 together, the heaviest parts stand in `(TsLean.piece fun _ => …)`, until each literal is at most 256. The body of a lambda counts for itself. `literal-size.ts` chooses them, `scope.ts` keeps them, `expr/emit.ts` writes them.
- **Change of the library, `lean/TsLean/List.lean`:** `@[noinline] def piece` and `@[simp] theorem piece_eq`. It lands with the other changes of the library that are ready then, after T-P6-740.
- **The threshold** is half of the least size that stopped Lean (1,200 fractions in a record of lists).
- **Constants at which Lean stops, before** (the real translator, a constant and a function alike, found to within a twelfth), as integers / fractions / texts: flat list 6,400 or more for each; record of records 2,000 / 1,600 / 3,800; record of lists 1,500 / 1,200 / 2,400. Refused by name before Lean sees them: a flat record over 256 fields (`TSL-E500`), a tuple from about 1,000, and by the limit of 10,000 a list of records (3,200 constants), a dictionary and a Map (1,600 entries).
- **After:** a record of records with 6,400 integers and with 6,400 fractions, and a record of lists with 6,400 integers, all build; no stop was found. The other kinds were not measured after at that size; the rows build each of them over its old limit. By hand in Lean: a record of records with 16,000 integers takes 62 s, with 30,000 it takes 175 s.
- **Rows:** `literal-in-pieces.test.ts`, 9 tests. Six forms (record of records and of lists, each with integers, fractions, texts), each just under the threshold, just over it and over the old limit: 18 constants that Lean compiles, all values compared with Node. The control takes the pieces out of the six large ones, and Lean stops at each. Also in a function, a list, several statements, a lambda and a tuple.
- **Proofs:** `rfl`, `simp`, `decide` and `native_decide` hold on a part in the middle of a large literal as they do for a small one.
- **Impact, local:** the text of 5 modules changes in 561 recorded programs, all of tests for large literals: `literal-of-many-elements` (`calls`), `constant-kernel-budget` (`input`, `refused`), `concatenation-of-many-parts`, `literal-in-pieces`. `List.lean` itself is read by every Lean build.
- **Distance of the recorded programs** to the threshold of 600: beside the four fixtures above, one declaration is over it, `wide` of `constant-from-plain-object/refused.ts` (2,404), whose text does not change. Then come fixtures that test size too: a list of 400 numbers (404), `declaration-too-large` and a list of 300 (304 and less). The first other one has 142 (`binder-of-a-number-field`, `runsNil`).
- **Mutants:** 13 by hand, 13 killed. `all-taken` met the time limit in the whole file, so it ran again with the four unit rows alone: all four are red.
- **Ran on 6849e0390:** the gate groups `static-steps`, `source-readers`, `guards`, `source-rows`: 0. `check-test-types` ok. All files of `packages/translate/test` and `lean-of-recordings.test.ts`: 434 files, 5,732 tests, 3 red. `record-tsir --check`: 580 recordings unchanged. `run-generators main`: green, nothing changed. `lean-of-recordings`: 830 programs, 43,705 declarations, Lean accepts 820; the other 10 are the large types of T-P6-448, 0 failures (22.1 min at 4 jobs).
- **The 3 red rows** are those of T-P6-740 on this base (`mutation-expr-s02` twice, `mutation-expr-s08` once). Its author repaired them in bf40c097b, which is not in this base.
- **Instruction 5:** the comment of `value-printer.ts` is right again. After it only the gate groups ran again.
- **Not run:** `pnpm check` (the sentinel), the suites of `front`, `cli` and `drt`, the long generators.
- **Next:** the rebase, when T-P6-751 has its new head.

### 2026-12-31T06:25Z · obj-O6 · review → review
- **Head:** the code is a0bc1ba64, on 89a16b717 (T-P6-740, T-P6-751 and T-P6-761 on main 45b3246a9). It no longer stands on T-P6-731.
- **The rebase:** one conflict, the rows of `fixtures/README.md`. They are files under `fixtures/provenance/` now. The code is the same.
- **New since 7517d45f5:** a row, no code. `undefined-as-an-argument.test.ts` runs `split` with a limit that is `undefined` in words, that may be `undefined`, and that is a number, in Lean against Node. Without the limit check of T-P6-740 Lean rejects the first two.
- **Ran on a0bc1ba64:** `literal-in-pieces`, `literal-of-many-elements`, `constant-kernel-budget`, `undefined-as-an-argument`, `mutation-expr-s02` and `mutation-expr-s08`: 6 files, 267 tests, green, with the three rows that were red before T-P6-740. tsc ok. The gate groups `static-steps`, `source-readers`, `guards`, `source-rows`: 0.
- **Impact:** against 89a16b717 the text of 5 modules changes in 563 programs, all fixtures, the same count as before.
- **Not run on this head:** whole suites, `record-tsir --check`, `lean-of-recordings`, `pnpm check`.
- **Next:** T-P6-659 and T-P6-514 raise the TSIR to `tsir/0.21`. If they land first, the two recordings are made again.

### 2026-12-31T06:49Z · obj-O6 · review → review
- **Head:** the last code commit is 5dd16134f, on T-P6-731 and 16f1e4004 (T-P6-740, T-P6-751 and T-P6-761 on T-P6-659 and T-P6-514). `git range-diff 89a16b717..d81c8e937 816c93005..0eb9f482c`: all six commits are equal. 5dd16134f makes the two recordings again on `tsir/0.21`.
- **Ran on 5dd16134f:** the six test files of the entry above, green, with the three of T-P6-731 9 files and 300 tests; tsc and `check-test-types` ok; `static-steps` 0; `record-tsir --check` green, 584 recordings.
- **DRT:** the DRT mutation results are older than `List.lean`; not repeated (D-35). They were older than other files of the library before. `drt-mutation.mjs --check-fresh --scope program` ends with 0 on d81c8e937.
- **For the hold:** all suites that start Lean, `verify` with its report and digest, and `lean-of-recordings`.

### 2026-12-31T07:53Z · obj-O1-rev-262 · review → done
- **Approved:** 5dd16134f, which is a0bc1ba64 on the new base with its two recordings made again.
- **Kind of change:** wide (PROTOCOL §9.2): `lean/TsLean/List.lean` changes. The wide run is one hold for T-P6-740, 751, 761, 731 and 741: two holds of landing place 1, on code that differs in three files of T-P6-757 in `packages/cli` only. Head 3abd5d903 on main fd022f430, files run / reused, all green: front 367 / 5, translate 431 / 4, drt 51 / 0, tsir 41 / 21, smt 20 / 3, script-tests 118 / 66, features 12 / 3; among them `lower-panic*`, `deep-types-cost`, `construct-coverage` and `lean-of-recordings.test.ts`. Head ba79ebde0 on main fa4ace8a7: cli 52 / 60 and the other suites green, five of the six throw-free shares green. The sixth was red in `literal-of-many-elements/refused.ts#joinedList` alone, a row of T-P6-256 at Lean's limit of heartbeats, which T-P6-768 repairs. The entry stands on b6c66097f, which has these commits unchanged. **Open when I write this:** throw-free whole together with T-P6-768, and the gate readers. The landing merges only when both are green.
- **Read:** the weights and the cut in `literal-size.ts`, `TsLean.piece` and its theorem, the value printer. In every range-diff since my reading the code is the same.
- **By me, in real Lean, on 7517d45f5:** 28 values of literals in pieces are those of Node, and a false one is rejected.
- **`lean-of-recordings`, whole:** exit 0 on the join b7a9ff484: 834 programs, 824 accepted, the 10 others are the known types that are too large.
- **By the author:** the text of 5 modules changes in 563 programs, all in fixtures.
- **The DRT mutation results** on main were older than library files before this task already. 2f59c90c1, below this entry, has the run of every mutant again on c4170510b (674 of 717 killed); it is not mine.
