---
id: T-P6-504
title: "The order of the fields and variants of a type comes from the TypeScript checker, and changes with its version"
phase: P6
lane: front
status: done
owner: obj-O1-rev-401
claimed_at: 2026-12-28T16:33Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/member-order.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/translate/test/recorded/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/drt/mutation.json"
  - ".reports/tsl/verify/report.json"
  - "spec/components/009-discriminated-unions.md"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/changes/CCR-EL-515.md"
  - "packages/front/test/type-order.test.ts"
  - "packages/front/test/own-nested-class-types.test.ts"
  - "packages/front/test/subset-of-a-named-union.test.ts"
  - "packages/front/test/synthesized-names.test.ts"
  - "packages/front/test/two-tag-fields.test.ts"
  - "packages/front/test/field-named-union.test.ts"
  - "packages/front/test/generic-nil-alias.test.ts"
  - "packages/front/test/object-prototype-field.test.ts"
  - "packages/front/test/union-capability.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/test/refused-owner.test.ts"
  - "packages/translate/test/schema-tagged-struct.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-515
---

# T-P6-504 — The order of fields and variants is ours, not the checker's

> **Filed 2026-12-28T12:07Z under PROTOCOL §16** by obj-O1-rev-401, a case of O5, on the coordinator's order. Found in the trial with TypeScript 7.1.2 for T-P6-505, and worth doing before it.

## Goal
The order of the fields of a structure and of the variants of a union follows from the source text, so the same program gives the same TSIR whatever order the checker answers in.

## Why
Measured on 2026-12-28 by asking both checkers for `getPropertiesOfType`, three runs each, the same answer in every run of one version:

| Type | 7.0.2 | 7.1.2 |
|---|---|---|
| `class Allow extends Data.TaggedClass("Allow")<{ subjectId; durationMillis }>` | `pipe _tag subjectId durationMillis` | `subjectId durationMillis _tag pipe` |

Object types, intersections, mapped types and `Schema.TaggedClass` came in the same order in both. In the trial three of the 53 goldens changed (`matcher-union`, `schema-union-widening`, `tagged-data-union`), and they are equal once every list is sorted. In `matcher-union` the variants of the union change places too, not only `_tag`.

Two reasons why this is more than a golden:
- `spec/components/015-jscollections-semantics.md` defines `Object.keys(r)` as the declared field names in declaration order. Where the order comes from the checker, that is not what we give. Not checked: whether an accepted program can ask for the keys of such a type.
- The checker sorts the members of a union by numbers that it gives in the order in which it is asked (`packages/front/test/support/kept-checker.ts` says so). So the order of the variants may also depend on what else the program holds, within one version. Not shown by a program yet.

## Instructions
1. Find each place where the order of `adapter.properties` or `adapter.unionParts` reaches the TSIR (`types/collect.ts`, `types/map-type.ts` and `types/structural.ts` are the first to read), and first show with a program whether the order of variants can change within 7.0.2.
2. Give the order from the source: a field by the place of its declaration, a variant by its place in the written union, and a rule for what is declared outside the project (`_tag` of a library's base class). Choose the rule for `_tag` by what Node gives for `Object.keys` of such a value.
3. A test that hands the front end the properties and union members in another order and gets the same TSIR.

## Decided (coordinator, 2026-12-28)
- One rule: as written; where nothing is written, by name. Variants of a union that no source writes go by tag, fields of bases that no `extends` joins by field name.
- The six goldens that change may change: `matcher-union`, `schema-union-widening`, `payment-service`, `policy-history-options`, `policy-relationship-signature`, `tagged-data-union`.
- The generated names of unions that nobody declares change once. The change entry says how a user finds the new name.
- Rows: two imports swapped, the files of two bases swapped, a file moved to another folder, the same output each time.
- A guard that new code takes no order from the checker past the helper, if it stays simple.
- The trial is `refs/tsl/old/504-order-try` (0a262f8f8). It goes before T-P6-371, which left the three files of `types/` out (78b0bf64b); if this is not `done` when the gate of T-P6-350, 351 and 353 has landed, T-P6-371 goes first.
- Existing tests that have the old order written in them are added to `touches` by name before they are changed.

## Acceptance criteria
- [x] The test of instruction 3, red before
- [x] `Object.keys` of a tagged data class: refused, or the same answer as Node's, by a row
- [x] Every golden that changes is named, with the reason
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The move to TypeScript 7.1.2 (T-P6-505).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T17:50Z · obj-O1-rev-401 · code ready for review, two runs still owed

- State: code head 1738732d7 on `tsl/T-P6-504-order-is-ours`. Not `done`: `.reports/tsl/drt/pr.json` and 45 of 717 results of `.reports/tsl/drt/mutation.json` are of the old order. Both runs come once, on the head rebased over gate 2 (coordinator).
- The rule: as the source writes it; where nothing is written, by name (EL-COMP-018 revision 1.20). `types/member-order.ts` sorts the mapped fields; it imports nothing as a value from another file of `types/`. Variants: `byVariantName` in `map-type.ts`.
- New test `type-order.test.ts`, 7 rows. One is the acceptance row for the keys of a tagged data class: refused, because Node gives them in the order of the argument; it is green on main too. Of the other 6, on main's `src/types` 5 are red; the row with the two swapped imports passes there too, because the files of the bases are read by name before `main.ts`. An earlier form of the test, with the entry file first, had that row red and the two rows about files green.
- The guard for new code is its last row: with the checker's property lists reversed, the corpus gives the committed TSIR. It does not reverse the members of unions.
- Changed on purpose: 6 goldens, their corpus Lean, 31 recordings. Each recording was compared with its old content: equal once the order of `types`, `fields` and `variants` and the generated union names are set aside; status and codes of every declaration are equal.
- 10 test files had the old order written in them and got new expectations: own-nested-class-types, subset-of-a-named-union, synthesized-names, two-tag-fields, field-named-union, generic-nil-alias, object-prototype-field, union-capability (front), refused-owner, schema-tagged-struct (translate). `lower-panic` and its sweep list name the new reads.
- Digest, claims part: `provenNotCompared` 0 to 107 with the step detail `b:not-compared`, only because `pr.json` is of the old order; it has to be 0 again after the run. 956 of 956 theorems PROVEN, verdict pass.
- Runs, each file alone: the new test, the 20 files of the trial, the 30 files that read a changed recording: green. `tsc` clean. Quick checks: source-readers, guards, source-rows green; static-steps red in step 86 only (the 45 results). `guards` and `source-rows` ran before the last commit, which changes the new test and the list of the mutation scope.
- Names: a union that nobody declares has a new name where its variants were not in the order of their names; put the names in alphabetical order to find it (`UnionStoredCharged-26d7909d9f6f` is `UnionChargedStored-c3947ec4757a`). No proof in `proof/` uses an old one.
- Decided: a union alias in a `namespace` goes by name, because it declares no union here (coordinator agreed). An intersection has its fields by name, as the mapper merges it.
- Open: the sequence of a module's types and which fault is named first still follow the checker, T-P6-529.
- For T-P6-505: TypeScript 7.1 writes a base in `extends` as a type reference (`typeName`), 7.0 as an expression; `member-order.ts` reads both. The `baseTypes` query failed on 7.1.2, so it is not used.

### 2026-12-28T18:08Z · obj-O1-rev-401 · answers to the review of 1b157153b

- 1, repaired in 5bc89cbff: an interface merged from two files has its fields by name also where the declarations only extend other interfaces, and so has an interface that extends it. `dependsOnFiles` asks whether two declarations of one name, in two files, each lead to a holder. Three rows, each with the two files swapped; two are red before the repair, the third (fields in both files) held already.
- 2, left to T-P6-529: one record in two spellings. The last paragraph of the section in EL-COMP-018 says so, and the program is in that task.
- 3: a row for the spread. With `dependsOnFiles` always false 3 rows are red, with `spreadNames` switched off 2.
- 4: a literal key in brackets keeps its place; the table names a key computed from anything else, which stands at the end.
- Runs: `type-order` green; 54 goldens and 463 recordings unchanged by the repair; `lower-panic`, `lower-panic-fixtures` and six test files on names and order green, each alone.
- Still owed: `drt --profile pr` and the stale mutation results, once, after gate 2.

### 2026-12-28T18:10Z · obj-O1-rev-401 · the last line of the review

- `[k]` counted as the key `k`, because an identifier has a text too. Only a string, a number or a template without holes in the brackets is read as the key now. The reviewer's program is a row; it is red on the line before.
- The code is approved with this line (ab8aa09ce4c03d8c2). Still owed: the two runs after gate 2.

### 2026-12-28T21:45Z · obj-O1-rev-401 · on main after gate 2, the owed runs made, together with T-P6-529

- One branch for both tasks: `tsl/T-P6-529-list-of-types`, on main 0901ad3d0, tree 2449539275a44012934204660b45ab6b20e39a0e before this entry. `tsl/T-P6-504-order-is-ours` alone is out of date.
- Rebase: conflicts in the list of the panic sweep (both sides joined), in the comment of `tests/mutation-scope.test.ts`, and in generated files. Generated again: goldens and corpus Lean (no difference), 4 recordings.
- `pnpm ts-lean drt --profile pr`: exit 0, 227 of 227 functions, 44007 cases. `verify --gate`: pass, 956 of 956 PROVEN, `provenNotCompared` 0; the claims part of the digest is equal to main's.
- `drt-mutation.mjs --scope program`: exit 0; 53 results were stale (the 6 programs below), all 53 killed again. `--check-fresh --scope program` exit 0.
- `static-steps` (with step 86), `source-readers`, `guards`, `source-rows`: exit 0. The 19 changed or central test files, each alone: green. Not run: features, step 89, `pnpm check`.
- Programs of the corpus that change, with their Lean. The causes are the order of fields, the order of variants, and with it the generated name of a union nobody declares: `matcher-union`, `payment-service`, `policy-history-options`, `policy-relationship-signature`, `schema-union-widening`, `tagged-data-union`. T-P6-529 changes none.
- Recordings that differ from main, 39 in all:
  - by this task only, equal but for the order of `types`, `fields` and `variants`: `class-type-positions`, `refused-owner`, `synthesized-names` (front); `derived-field-names`, `field-name-capture`, `generic-nil-alias`, `index-variant-narrowing`, `intersection-narrows-a-field`, `literal-of-unknown-values`, `many-conditional-spreads`, `narrowed-nilable-variant`, `narrowed-to-some-variants`, `predicate-over-a-present-undefined`, `recursive-type-of-another-module`, `schema-tagged-struct`, `tag-of-a-claimed-variant` (translate)
  - by this task only, with a new generated name of a union too: `json-parse-of-a-tag`, `literal-at-a-record`, `member-of-an-undeclared-union`, `subset-of-a-named-union`, `unknown-field-by-union-key`, `tag-of-the-target`, `generic-held-through-a-union`, `constants-of-a-type` (translate)
  - the 15 that T-P6-529 changes, with their causes in its handoff; in `literal-at-a-union` and some others the order of this task comes on top.

### 2026-12-28T21:46Z · obj-O7-rev-421 · claimed → done
- Verdict: APPROVED, read in full: 1b157153b, its repairs up to 106c92c71, and the rebased branch at 955aea71b (`git range-diff`: 13 of 17 commits equal, the others a joined list, a comment and generated files).
- The order cannot make a statement false: `JSON.stringify` of a literal is written per call in Node's key order, and `Object.keys` of a direct literal is an external of its own for each order (asked of Lean and Node). Keys of a tagged data class are refused, by a row.
- Findings, all settled: a base merged from two files followed the file names (repaired); one record in two spellings (T-P6-529); two rows that were missing; literal and computed keys beside a spread.
- Recordings and goldens compared with main by a script of my own, strict but for the order inside type declarations, the sequence of the types, messages and codes: 44 of 45 equal; the last has one type more (T-P6-529, `StringOrNumber`).
- By the author, not run again by me: `drt --profile pr`, `verify --gate` (956 PROVEN, 0 not compared), the 53 mutants, the quick checks, the rows of the corpus.
- One rebase follows, over T-P6-565. The verdict holds if only generated files and context change; the recordings are compared with main again there.
- `pnpm check` has not run on this branch; it is deferred to the sentinel (PROTOCOL §9.2).
