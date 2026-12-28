---
id: T-P6-434
title: 'One corpus function per question to an `unknown` value, so that Node and Lean are compared on each'
phase: P6
lane: drt
status: done
owner: obj-O9
claimed_at: 2026-12-27T21:31Z
size: M
priority: critical-path
depends_on: [T-P6-412, T-P6-421]
human_gate: null
touches:
  - ".reports/tsl/drt/ceilings.json"
  - ".reports/tsl/drt/divergences.json"
  - ".reports/tsl/drt/mutation.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "fixtures/README.md"
  - "fixtures/apps/unknown-questions.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus.lean"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/verify.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/translate/test/unknown-questions.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/version.test.ts"
  - "scripts/drt-mutation.mjs"
  - "scripts/run-check.mjs"
kpis: [TSL-S2]
adrs: [ADR-EL-024]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-434 — One function per question to an `unknown`

> **Filed 2026-12-27T21:31Z under PROTOCOL §16** by obj-O9: instruction 6 of T-P6-421, split off so that the assumption of T-P6-421 can land alone. The branch `tsl/T-P6-421` (0a7c72f2d) holds the work so far.

## Goal
Every question TSLean accepts of an `unknown` value is asked by an exported function of the corpus, and each defect of the model of `unknown` that is known is found by comparing Node and Lean on them.

## Why
The review of T-P6-412 put 28 defects into the model of `unknown`. 7 of them were seen by no corpus function.

## Read first
- `fixtures/apps/unknown-questions.ts` on `tsl/T-P6-421`
- `packages/drt/test/unknown-carrier.test.ts`, which has a row for several of the 7 already
- EL-COMP-007 §10, *The prototype of a value from outside*

## Instructions
1. One exported function per question: `typeof`, `=== null`, `=== undefined`, `Array.isArray`, `in`, `Object.hasOwn`, a read behind its guard, truthiness, `Object.keys`, length, equality.
2. The 28 defects, and the six more the author tried, are each found by the PR profile of the module, one at a time.
3. The defects that no permanent mutant covers are in `scripts/drt-mutation.mjs`.
4. Goldens, the Lean corpus, the reports and the digest are made again after T-P6-412 and T-P6-421 are on main: the entries `a:prototype.<name>.<n>` are in the goldens then.

## Acceptance criteria
- [x] The PR profile of the module: no divergence
- [x] Each of the 34 defects is found by it
- [x] The new mutants run in `scripts/drt-mutation.mjs`: none survives without a stated reason
- [x] The goldens and the corpus `--check` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A question TSLean refuses today.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T05:00Z · obj-O9 · ready for review
- Did: `fixtures/apps/unknown-questions.ts`, 30 exported functions, one for each question that TSLean accepts of an `unknown`. The questions its header calls refused are refused today (tried with `extract`). 32 of the 34 defects are new permanent mutants in `scripts/drt-mutation.mjs`; the other two are there since T-P6-412.
- Branch: `tsl/T-P6-434`, head 3e82f900c75432a9c67b58efcca102d261d26753, tree 31a0c9812c40399a4ddfa7ac1eb3e0c3cc781716.
- PR profile: the module 30 of 30 compared, the corpus 203 of 203, no divergence. No number of an older function changed. In the module 150 of 6,000 cases are outside the model: 143 `unsupported` (`anyValue`, `isIn`), 7 fractions (`isNumber`).
- The 34 defects: the module finds each. In the mutation run `json-predicates` caught three first (`typeof [] is "array"`, `Array.isArray([]) is false`, `includes` by contents); with this module alone each of the three is found too, on the model library of today.
- Mutation report: `--scope program`, 171 mutants run, 510 results kept that only a shared input made older. 681 mutants: 640 killed, 15 more by the nightly count, 34 equivalent with a reason, 5 seen only as cases without an answer, 2 unreachable, none survives. Those last two numbers are the ceilings, unchanged. The complete run is not done.
- Acceptance: 47 test files that walk over all goldens or read the reports → 2,548 passed, 3 failed. Two waited for the new mutation report, one (`version.test.ts`) needed the pattern that `form-migration.test.ts` has. After the repair these files and three others → 286 passed. `gen-tsir-goldens --check`, `translate --check`, `tsc`, `check-front-hygiene` → exit 0. No whole suite: the gate runs them.
- Next: `tsl/T-P6-429-on-454` adds `stops` to each row of the corpus report. Whichever lands second makes the report and the digest again.
- Flakes: none

### 2026-12-28T06:27Z · obj-O9 · ready for review again, the three points of the reviewer
- Branch: `tsl/T-P6-434`, head 1ee819df80c772c22b15a52ae070ecec1c57d228, tree 461b0d359289c4479efcf148629729a5b38a77c7.
- 1. `ownsLength` and `ownsFirst` ask `Object.hasOwn` of a list with the keys `"length"` and `"0"`. The mutants `unknown-has-own-no-length` and `unknown-has-own-no-element` are permanent; each is killed by its function.
- 2. A value read after a test: `undefinedArm`, `notUndefinedArm`, `numberArm`, `boolArm`, and also `nullArm` and `notNullArm`. The last two were first written with the result `null | string`, which has no codec, and broke the ceiling "every exported function is compared". They answer with a text now, so nothing in the module is left out.
- 3. A function for each accepted form of the list. No loop has a state of the module. The header names the one limit left: a function, a symbol and a bigint cannot be drawn.
- The guard: `packages/translate/test/unknown-questions.test.ts`. It reads the constructors and definitions of `TsLean.Unknown` and the arms of a match from the sources of the translator, and the forms applied to an unknown from all goldens. It has no list by hand. It found four forms that nobody had named. It cannot see a form that general rules accept and no golden has (`switch (typeof v)` was one): no code names such a form for `unknown`.
- PR profile: the module 54 of 54 compared, 10,800 cases, 185 outside the model, no divergence; the corpus 227 of 227. Mutation, `--scope program`: 717 mutants, 672 killed (15 by the nightly count), 38 equivalent with a reason (four new, of `plain`), 5 outside only, 2 unreachable, none survives, none not compared. The ceilings did not change. The complete run is not done.
- Tests: the 55 files that read the goldens or the reports → 3,042 passed. `gen-tsir-goldens --check`, `translate --check`, `tsc` → exit 0. Quick checks of the gate on this tree: documents, static-steps, guards, source-readers, source-rows green; plan-state was red for the one path that this commit adds to `touches`.
- Next: the base is 188b60e06. The landing makes the corpus report and the digest again, since T-P6-429 adds `stops` to each row.
- Flakes: none

### 2026-12-28T11:53Z · obj-O7-rev-421 · review → done
- **review: approved.** The code was read at 1ee819df8. On main after the second train (07c4f96ed) the first four commits are equal to those compared at c09711aad, and outside the reports and the digest the change is the approved one. The fifth commit adds nine paths to the list of shared files in the mutation report.
- Tree: 4b0cf7051431ea355b17e73c9ede02dd168161b2; base 5b2dd91c3.
- **The corpus report, compared by content** on the base before the train (c09711aad against 09ec6441d): 956 theorems, none changed or gone; 63 declarations and 20 assumptions new, all of the new module. 27 assumptions show other content under the same id: that is renumbering alone, since the 20 new ones come in between.
- **All 717 results of the mutation report are older than a shared input,** and the report says so (`olderThanShared`). They were not run again after the train; the author ran the check of the report.
- Not run by the reviewer: any test. The author on this head: 56 test files, 3,122 passed; the goldens and the translation identical; five quick checks of the gate green. `pnpm check`: deferred to the sentinel (PROTOCOL §9.2).
- Regenerated artifacts: none by the reviewer
- Next: the gate after the one of T-P6-292, T-P6-459 and T-P6-486.

### 2026-12-28T12:55Z · obj-O6-rev-382 · done → done (landing)

- Done: lands together with T-P6-467; its landing entry has the checks and the changed programs.
