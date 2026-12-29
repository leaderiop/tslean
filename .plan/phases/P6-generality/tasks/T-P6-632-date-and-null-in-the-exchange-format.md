---
id: T-P6-632
title: "The exchange format between Node and Lean has `Date` and `null`, so the date functions of a library are compared"
phase: P6
lane: drt
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-29T15:57Z
size: L
priority: critical-path
depends_on: [T-P6-314, T-P6-610]
human_gate: null
touches:
  - "scripts/lib/tslean-imports.mjs"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "lean/TsLean.lean"
  - "lean/TsLean/Lib/DateOracle.lean"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Tests/Oracle.lean"
  - "lean/TsLean/Tests/Value.lean"
  - "lean/TsLean/Value.lean"
  - "lean/TsLeanCorpus/Apps/JsonKeys.lean"
  - "lean/TsLeanCorpus/Apps/JsonKeys.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/JsonParse.lean"
  - "lean/TsLeanCorpus/Apps/JsonParse.sourcemap.json"
  - "packages/cli/src/node-cli.d.ts"
  - "packages/cli/src/pipeline/against-node.ts"
  - "packages/cli/src/pipeline/own-calls.ts"
  - "packages/cli/test/dates-against-node.test.ts"
  - "packages/cli/test/libraries-against-node.test.ts"
  - "packages/cli/test/zones-against-node.test.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/as-called.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/handed.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/zones.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/drt/test/dates-and-null.test.ts"
  - "packages/drt/test/handed.test.ts"
  - "packages/drt/test/record-class-instances.test.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/date-objects.test.ts"
  - "packages/translate/test/no-codec-agreement.test.ts"
  - "packages/translate/test/string-or-date-union.test.ts"
  - "packages/translate/test/throw-values.test.ts"
  - "packages/tsir/src/reported-value.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/deep-values.test.ts"
  - "packages/tsir/test/null-and-undefined-option.test.ts"
  - "packages/tsir/test/record-member-form.test.ts"
  - "packages/tsir/test/spread-calls.test.ts"
  - "packages/tsir/test/string-or-date-union.test.ts"
  - "packages/tsir/test/value-cases.ts"
  - "packages/tsir/test/value.codec.test.ts"
  - "packages/tsir/test/value.golden.json"
  - "scripts/lib/census-against-node.mjs"
  - "scripts/lib/census-generality.mjs"
  - "scripts/tsl-census-against-node.mjs"
  - "spec/changes/CCR-EL-636.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-drt-encoding.md"
  - "tests/census-against-node.test.ts"
  - "tests/census-generality.test.ts"
  - ".reports/tsl/census/generality/**"
  - "packages/translate/src/types.ts"
  - "packages/translate/test/support/throw-free.ts"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/drt.test.ts"
  - "packages/translate/test/mutation-expr-s01.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/value-printer.test.ts"
  - ".reports/tsl/drt/mutation.json"
  - "vitest.config.ts"
kpis: [TSL-S3, TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-636
---

# T-P6-632 — `Date` and `null` in the exchange format

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7-rev-421 on the coordinator's order (the objective of T-P6-314), from the first run of that task.

## Goal
A function that takes or gives a `Date`, or a value that may be `null`, runs in Node and in Lean on the same inputs.

## Why
In the trial run of T-P6-314, 47 of the 67 values of tempo that go end to end were not run: `tsl-value/0` has no form for a `Date`, and `null` alone (an option whose `none` is `null`) has none either. Nearly the whole score of that library rests on functions that no test has compared.

## Instructions
1. A `Date` is its time value (EL-COMP-007 §10, realm.7). **An invalid `Date` (NaN) is a value of the format and is drawn often**; so are the largest and smallest time values, and dates around a change of the local offset.
2. **`null` and `undefined` stay apart** on both sides, in every type that has one, the other or both. An answer `null` where the model says `undefined` is a difference.
3. A `Date` that a call changes is seen: the arguments after the call are compared as today. Say what holds when one `Date` is given twice.
4. A regular expression stays out. The report gives the reason.
5. **Inputs that reach the work** (coordinator, 2026-12-29). `fixedLengthByOffset` of tempo threw in all 200 cases and `parseNumber` of std-semver in 193. They get inputs that the library itself passes to them, from its tests or its callers, and not ones chosen by hand to come out equal.
6. For every function that `Date` and `null` open, the page says how many cases gave a value. One that only threw is not counted as compared.
7. **Zones** (coordinator, 2026-12-29). A library that reads local time is compared in UTC, in a zone with summer time (around both changes of the clock) and in one with a half hour. The page names them.
8. **The line** (same order). The page splits the cases that gave no equal value into those where both threw and those outside the model, in total and per function. A function with fewer than 30 equal values, or with one and the same answer in all of them, is weakly compared and not counted, unless its result type has one value only. The line is written before it is applied.
9. Run the three libraries again, and raise the guarded numbers of T-P6-314.

## Acceptance criteria
- [x] An invalid `Date` crosses in both directions, and a model that takes it for a valid one is found
- [x] A model that gives `undefined` for `null`, and the reverse, is found
- [x] `fixedLengthByOffset` and `parseNumber` return in a good part of the cases, with inputs of the library's own. **Of all cases it is a small part:** `fixedLengthByOffset` returns in 26 of 1026 and `parseNumber` in 252 of 1200. Of the library's own inputs nearly all return: 26 of 26 and 199 of 200. `fixedLengthByOffset` stays weak, so it is not counted
- [x] A model without summer time, one that changes the clock an hour late, and one that is off by a half hour are found
- [x] The number of compared declarations per library, before and after, by name
- [x] Any difference from Node is told to the coordinator at once and filed before this task closes
- [x] Hand-applied mutants of each changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T18:25Z · obj-O7-rev-421 · claimed → review
`Date` and `null` cross between Node and the model. **86 of the 112 end-to-end values are compared and equal (it was 41): 60 of 75 functions, 26 of 37 constants. No value differs in any zone.**

| Library | Functions | equal, before → now | weak | only threw | outside | not run | Constants equal |
|---|---|---|---|---|---|---|---|
| std-semver | 13 | 9 → 8 | 2 | 0 | 3 | 0 | 16 of 16 |
| tempo | 58 | 3 → 48 | 1 | 2 | 6 | 1 | 8 of 9 |
| zod | 4 | 3 → 4 | 0 | 0 | 0 | 0 | 2 of 12 |

Every value is in `against-node.md` by name.
- **The cases of these functions in UTC:** 62748, of which 25615 gave an equal value, 16489 threw on both sides and 20644 are outside the model. A third is outside, so "compared" is no statement about those inputs. `diffHours` gave only 2 different answers.
- **Weak, not counted** (the line was committed before it was applied): `formatComparator` (2 equal values), `isWildcard` (632 equal values, all one answer), `fixedLengthByOffset` (26 equal values, 4 answers). std-semver falls from 9 to 8 by this line.
- **Only threw:** `isFuture` and `isPast` of tempo.
- **Inputs of the library's own:** `own-calls.ts` records what the library's tests pass. No clock ends the recording, and a test gets only those modules of Node that compute (both after the reviewer read ahead).
- **Zones:** UTC, `Europe/Paris` and `Asia/Kolkata`, each in a process of its own.
- **Hand mutants:** 28 of 28 killed, before the last rebase and before the repair of `own-calls.ts`. The two new rows of that repair are red with the old recorder.
- **DRT mutation:** the 44 results whose program changed were run again (`--scope program`): 717 mutants, 672 killed, 0 survived, 38 equivalent, 5 outside only, 2 unreachable, 0 errors. No status moved. The other 673 results were measured before this change of the harness, so the full run (`--all`) is open.
- **Corpus:** 229 of 229 functions compared, and `pr.json` is unchanged. In `JsonKeys` and `JsonParse` the codecs for a record with a nullable field are new.
- **Tests of others that changed:** `drt.test.ts`, `oracle.test.ts`, `no-codec-agreement.test.ts` and `value-printer.test.ts` expected that `null` is refused or named the old message; `mutation-expr-s01.test.ts` had an opaque type without `origin`.
- **Suites** of `tsir`, `drt` and `translate` on e7b339bae: 519 files, 9095 passed, 1 skipped, none failed.
- **Not run:** `pnpm check`.

### 2026-12-29T22:40Z · obj-O7-rev-421 · rebased over T-P6-610 on `main` (bbf75c7fd)
- **By hand:** the digest of the corpus report, which conflicted. It and `.reports/tsl/verify/report.json` were made again together. Against `main` one number in the report moved: the kernel replays 2878 declarations, it was 2877.
- **The census was run again and no committed file moved:** 86 of 112, 0 differ in three zones.
- **Generators:** goldens, corpus Lean, loop examples and recorded TSIR are what is committed; DRT profile `pr` 229 of 229.
- **`throw-free`, whole, 8988 functions:** the first run had one fault and no value that differs. `tailAt` of `shared-types/cycle/b.ts` holds `null`, so it is compared for the first time. In one of its 5 calls the drawn argument nests deeper than Lean's 512, and the code generator gave no answer. The calls have a limit of 10000 now, set behind the program, which is still judged with the normal one: all 5 calls as in Node. No entry of `not-compared.json` goes.

### 2026-12-29T23:13Z · obj-O7-rev-421 · on the reviewed head of T-P6-657 (791a5a5e7, not yet on `main`)
- No conflict; in `throw-free.ts` both changes stand. §8.8 no longer names a derived class as the example of a constructor that the model does not have: with T-P6-657 it has one.
- **No committed file moved** when each was made again on this base, one after the other: the census (86 of 112, 0 differ; zod has some 25 derived classes, so this could have moved), goldens, corpus Lean, loop examples, the judge, all recorded TSIR, `verify` with the digest, and DRT profile `pr` (229 of 229).
- **Tests on 7a3bf1b66** (after it only the two entries changed): the 53 files that are changed or that `affected-tests.mjs` names, 1410 passed, none failed. `check-test-types` green.
- **`throw-free`:** only `--only shared-types/cycle` ran with the new limit, on 360796f43: 0 faults, `tailAt` 5 of 5 as in Node. The whole run was not repeated; the last one was before that line. `throw-free-programs-1` to `6` were left out of the 53 files.
- **Not run on this base:** the whole suites of `tsir`, `drt`, `translate` and `cli`, and `throw-free` whole. The gate of the landing is that run (coordinator, 2026-12-29).

### 2026-12-29T23:14Z · obj-O1-rev-262 · review → done
- **Read:** the task up to 8712262a4, with the range-diff over T-P6-610 and T-P6-657. New since my yes to the content: §8.8 names no derived class any more as a constructor that the model does not have, which is right since T-P6-657.
- **`set_option maxRecDepth 10000` in `throw-free.ts`**: tried with and without it before the rebase. It is needed for a deeply nested argument, and hides no difference.
- **Ran by me on 7a3bf1b66** (after it only two entries in task files changed): `static-steps`, `guards` (489), `source-readers` (315), `source-rows` (74), green.
- **By the author on 7a3bf1b66:** 53 test files, 1410 passed, none failed, `throw-free-compared` with its new limit among them; census, goldens, recordings, `verify` and DRT `pr` made again, no committed file moved; `static-steps` on 8712262a4.
- **Not run on this base, so open until the gate has run them:** `throw-free` whole, `throw-free-programs-1` to `6`, and the whole suites of `tsir`, `drt`, `translate` and `cli`.
- Whole suites: in the gate.

### 2026-12-29T23:37Z · obj-O1-rev-262 · the commit for the replay rows (fc6b6ccdc), read
- **Lean is asked now, and agrees.** `analyze` on the fixture with the real oracle: `absent` (`y` is `null`) and `loop` (`next` is `null`) give `+Inf` in Node, and Lean agrees; for `date` (`y` is a `Date`) it agrees too, and the row stays "unconfirmed", since the clone erases the `Date`. None of the three functions reads `y`: the rows show that Lean takes such an input, not that it reads it right.
- **No other row should have moved.** 16 rows are still skipped, and for each the replay itself did not run: no export, an object that only a constructor makes, a function as the input, or a value that replay does not make. None is skipped because Lean cannot take the value.
- **Ran by me on fc6b6ccdc:** `analyze-lean-replay.test.ts` whole, 38 passed.
