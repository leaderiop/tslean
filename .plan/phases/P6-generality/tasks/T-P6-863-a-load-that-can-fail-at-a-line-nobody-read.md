---
id: T-P6-863
title: "A load that can fail at a line that the model does not run: each theorem that rests on it says so, and a list of makers that end normally"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2027-01-01T20:25Z
size: L
priority: critical-path
depends_on: [T-P6-862]
human_gate: null
touches:
  - "packages/front/test/what-a-load-gives.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/front/src/held-early.ts"
  - "packages/front/src/lower/node-globals.ts"
  - "packages/front/test/held-early.test.ts"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - "fixtures/golden/tsir/**"
  - "packages/front/src/adapters/effect-copies.ts"
  - "tests/fixtures/gate0/rows.mjs"
  - "packages/front/test/fixtures/schema-wiring-origin/endless.ts"
  - "packages/front/src/adapters/effect-ends.ts"
  - "packages/front/src/adapters/effect-release.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "fixtures/provenance/packages_front_test_fixtures_load-ends_tsconfig.json_tsconfig.fails.json_ends.ts_fails.ts.md"
  - "packages/front/src/node-syntax.ts"
  - "packages/front/test/fixtures/load-ends/**"
  - "packages/front/test/support/loads-that-fail.ts"
  - "packages/tsir/src/builtins/ends-for.ts"
  - "packages/tsir/src/builtins/index.ts"
  - "spec/components/013-tsl-report.md"
  - "tests/builtin-facts-guard.test.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/ends-normally.ts"
  - "packages/front/src/adapters/effect-types.ts"
  - "packages/front/src/lower/load-order.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/unread-code.ts"
  - "packages/front/test/ends-normally.test.ts"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/test/assumption-texts.test.ts"
  - "packages/translate/test/recorded/**"
  - ".plan/mutation-scope.json"
  - "docs/getting-started.md"
  - "docs/unsupported-features.md"
  - "spec/changes/CCR-EL-863.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-863
---

# T-P6-863 — A load that can fail at a line that the model does not run

> **Filed 2027-01-01 under PROTOCOL §16** (O5) by obj-O5, on the order of the coordinator; split from T-P6-862. The program is t41 of the Gate 0 study (G0-13; branch tsl/T-P6-857-gate0-programs).

## Goal
Where the load of a file can end with an error, or never end, at a line that the model does not run, each theorem that rests on that load says so. Where it is known to end normally, nothing is said.

## Why
A `throw` at the top refuses the whole file. `export const r = BigInt("x")` and a rejected `await` refuse only `r`; the functions beside it, and those of each file that imports it, are PROVEN, and nobody can call them.

Constants that are accepted are no better. Measured at 2af6cbb4c: `export const a = must(-1)`, where `must` throws, `export const b = spin(1)`, whose loop never ends, and `export const c = down(-1)`, whose recursion never ends, are all extracted, and a function beside them has no word about it. So the question is asked of each line, modelled or not.

The question is not whether the front end refused the line, but whether it can throw or never end. Measured with the front end of T-P6-847, for theorems' declarations that are accepted:

| | accepted | some line not modelled, own file or one that it loads | the same with the list below by name |
| --- | --- | --- | --- |
| qadi core | 147 | 139 | 9 |
| qadi audit | 163 | 155 | 21 |
| qadi devtools | 190 | 146 | 33 |
| qadi http | 129 | 120 | 10 |
| qadi predicate-prisma | 149 | 141 | 11 |
| qadi predicate-sql | 151 | 143 | 13 |
| our corpus, 489 projects | 21942 | 1113 | 73, in 11 projects |

The last column asks only for the name of the maker and not for the form of its argument, and it leaves out the constants that are accepted, so it is a lower bound.

## Instructions
1. Each maker on the list has the exact form of argument for which it ends normally: `new Map()` without argument or with an array literal of pairs; `new RegExp` of a literal that the engine itself compiles, in the oldest Node that we support; `Schema.TaggedStruct` of a literal name and an object literal whose members are on the list themselves. Another form, a spread, a value from outside: entry.
2. The proof of a row is a run in Node on both versions, generated from the list and not written beside it. For Effect it holds for the releases known as unchanged (`a:installed-effect`); an unknown or changed copy has no list. The release number is in the key of the row.
3. A function of the project is followed into its body with the means that already judge "throws nothing" (T-P6-573) and "ends". No second reading of our own; what they do not know is an entry. What is there: `throws` of an extracted function (`throws.ts`), the `throws` facts of the catalogue of built-ins (`builtins/throws.ts`), and for Effect `schemaWiring` with its `doubt` (`adapters/effect-types.ts`). For "ends" there is nothing yet: a loop other than one over a list, and recursion, are not known to end.
4. One entry for each theorem, not one for each line: how many lines, in which files, the first one named. All of them stand in the report. Short on screen.
5. Two rows against a wrong list: a maker on the list whose argument throws (a getter, a function called at once inside the argument), and an accepted maker after a line that is not on the list.
6. Three functions of qadi keep their entry, and no exception is made by name. `spanStruct` gives its parameter to `Schema.Struct`, which reads its keys and values; `portWire` reads `spec.question` and `spec.answer`, where a getter would run; `nonePort` reads `d.none.answer` and calls `d.make`. To know more, the argument of each call would have to be carried into the body: a second way to read a function.

## Acceptance criteria
- [ ] t41 of the study is green with the words of this task → exit 0
- [ ] Each row of the list is run in Node on both versions, from the list
- [ ] The two rows of instruction 5 fail when the check of the argument, or the walk past the first line, is taken out
- [ ] The count is repeated with the exact forms, for qadi, the outside projects and our corpus, and stands in the handoff
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- What a `require` of an ES module gives: T-P6-862.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
