---
id: T-P6-503
title: "11 tests that compare Lean with Node still have a printer that can hide a difference, and 99 one of their own that hides none"
phase: P6
lane: translate
status: done
owner: obj-O2
claimed_at: 2026-12-28T13:53Z
size: M
priority: critical-path
depends_on: [T-P6-427]
human_gate: null
touches:
  - "packages/translate/test/callee-option-unwrap.test.ts"
  - "packages/translate/test/external-lossy-arguments.test.ts"
  - "packages/translate/test/field-added-by-predicate.test.ts"
  - "packages/translate/test/name-capture.test.ts"
  - "packages/translate/test/narrowed-constant.test.ts"
  - "packages/translate/test/narrowed-to-some-variants.test.ts"
  - "packages/translate/test/narrowing-filters.test.ts"
  - "packages/translate/test/nilable-operand-of-or.test.ts"
  - "packages/translate/test/predicate-over-a-present-undefined.test.ts"
  - "packages/translate/test/primitive-or-record-union.test.ts"
  - "packages/translate/test/uncalled-local-function.test.ts"
  - "packages/translate/test/value-printer-guard.test.ts"
  - "packages/translate/test/flatmap-result.test.ts"
  - "packages/translate/test/generic-nil-alias.test.ts"
  - "packages/translate/test/lean-reserved-names.test.ts"
  - "packages/translate/test/spread-merge.test.ts"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/union-helper-names.test.ts"
  - "packages/drt/test/unknown-lean.ts"
  - "packages/translate/test/libconst-rows.test.ts"
  - "packages/translate/test/es-global-functions.test.ts"
  - "packages/translate/test/unary-plus.test.ts"
  - "packages/translate/test/alias-variant-order.test.ts"
  - "packages/translate/test/array-index-callbacks.test.ts"
  - "packages/translate/test/array-of-nils-into-unknown.test.ts"
  - "packages/translate/test/array-sort.test.ts"
  - "packages/translate/test/array-to-sorted.test.ts"
  - "packages/translate/test/checker-string-fidelity.test.ts"
  - "packages/translate/test/claimed-module-function.test.ts"
  - "packages/translate/test/claimed-rest-parameter.test.ts"
  - "packages/translate/test/collection-constructors-annotated.test.ts"
  - "packages/translate/test/collection-constructors.test.ts"
  - "packages/translate/test/constant-alias-name.test.ts"
  - "packages/translate/test/constant-false-tag-cast.test.ts"
  - "packages/translate/test/constant-held-function-call.test.ts"
  - "packages/translate/test/constant-initialiser-16.test.ts"
  - "packages/translate/test/constant-kernel-budget.test.ts"
  - "packages/translate/test/constant-long-text.test.ts"
  - "packages/translate/test/constant-undefined-field.test.ts"
  - "packages/translate/test/constants-of-a-type.test.ts"
  - "packages/translate/test/effect-gen-emission.test.ts"
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/fresh-shapes.test.ts"
  - "packages/translate/test/json-parse-of-a-tag.test.ts"
  - "packages/translate/test/lambda-builders.test.ts"
  - "packages/translate/test/literal-alias-text.test.ts"
  - "packages/translate/test/literal-keyed-collections.test.ts"
  - "packages/translate/test/literal-keyed-lookups.test.ts"
  - "packages/translate/test/literal-tag-unions.test.ts"
  - "packages/translate/test/lone-surrogate-literals.test.ts"
  - "packages/translate/test/loops.test.ts"
  - "packages/translate/test/loose-equality-same-type.test.ts"
  - "packages/translate/test/map-get-interpreted.test.ts"
  - "packages/translate/test/map-size-write-back.test.ts"
  - "packages/translate/test/name-collision.test.ts"
  - "packages/translate/test/named-unknown-list.test.ts"
  - "packages/translate/test/null-and-undefined-option.test.ts"
  - "packages/translate/test/optional-list-of-unknown.test.ts"
  - "packages/translate/test/optional-tag-is-no-variant.test.ts"
  - "packages/translate/test/predicate-intersection-narrowing.test.ts"
  - "packages/translate/test/reads-of-an-absent-tuple.test.ts"
  - "packages/translate/test/record-plain-map-reads.test.ts"
  - "packages/translate/test/reflection-on-const-object-literals.test.ts"
  - "packages/translate/test/regex-match-all.test.ts"
  - "packages/translate/test/regex-match.test.ts"
  - "packages/translate/test/schema-nested-record.test.ts"
  - "packages/translate/test/schema-tagged-struct.test.ts"
  - "packages/translate/test/set-spread-beside-a-nil.test.ts"
  - "packages/translate/test/shadowing.test.ts"
  - "packages/translate/test/splice-rebinding.test.ts"
  - "packages/translate/test/string-or-date-union.test.ts"
  - "packages/translate/test/support/value-printer.ts"
  - "packages/translate/test/text-cast-to-a-tag.test.ts"
  - "packages/translate/test/union-keyed-maps.test.ts"
  - "packages/translate/test/union-narrowing-paths.test.ts"
  - "packages/translate/test/unknown-element-after-nil-test.test.ts"
  - "packages/translate/test/unknown-element-nil-test.test.ts"
  - "packages/translate/test/unknown-passthrough-params.test.ts"
  - "packages/translate/test/unknown-record-entries.test.ts"
  - "packages/translate/test/unknown-tuple-member-narrowing.test.ts"
  - "packages/translate/test/variant-shape-collision.test.ts"
  - "packages/translate/test/value-printer.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-503 — The last printers of their own

> **Filed 2026-12-28T11:44Z under PROTOCOL §16** by obj-O2, on the coordinator's order: the second slice of T-P6-427.

## Goal
Every test of `packages/translate` that compares Lean with Node writes Node's value with `support/value-printer.ts`, and the list of the guard is empty but for the files that print by hand on purpose.

## Why
T-P6-427 converted the tests that no other task held. Of the rest, 11 can take `null` for `undefined`, NaN for a fraction, or a throw for a failure of the model: a false result there stays green. The others have one word for each value of a type.

## Read first
- T-P6-427, its handoff log; the lists in `packages/translate/test/value-printer-guard.test.ts`

## Instructions
1. First those that can hide a difference: callee-option-unwrap, external-lossy-arguments, field-added-by-predicate, name-capture, narrowed-constant, narrowed-to-some-variants, narrowing-filters, nilable-operand-of-or, predicate-over-a-present-undefined, primitive-or-record-union, uncalled-local-function.
2. Then those that hide none, as they come free: array-index-callbacks, array-of-nils-into-unknown, array-sort, array-to-sorted, claimed-module-function, claimed-rest-parameter, clock-reads, codec-block, collection-constructors-annotated, collection-constructors, constant-alias-name, constant-calls-function, constant-false-tag-cast, constant-held-function-call, constant-initialiser-16, constant-kernel-budget, constant-long-text, constant-undefined-field, constants-of-a-type, es-global-functions, expression-chain-depth, false-theorems, flatmap-result, flow-conversions, fresh-shapes, gen-type-arguments, generic-nil-alias, index-eval-order, json-parse-of-a-tag, lambda-builders, lambda-result-exactness, lean-reserved-names, libconst-rows, library-callback-flows, literal-alias-text, literal-keyed-collections, literal-keyed-lookups, literal-tag-unions, local-types-scope, lone-surrogate-literals, loops, loose-equality-same-type, map-get-interpreted, map-size-write-back, model-run, mutation-emit-print, mutation-expr-s02, mutation-expr-s06, mutation-expr, mutation-model-run-library, name-collision, named-unknown-list, nested-option, nilable-externals, null-and-undefined-option, number-literal-unions, optional-chain-calls, optional-chain-tag, optional-element-both-nils, optional-list-of-unknown, optional-tag-is-no-variant, oracle-post-state, port-operation-argument, predicate-intersection-narrowing, reads-of-an-absent-tuple, record-member-codec, record-plain-map-reads, reflection-on-const-object-literals, regex-match-all, regex-match, set-spread-beside-a-nil, shadowing, shapes, shared-member-variants, splice-rebinding, spread-merge, string-or-array-unions, string-or-date-union, string-trim, support/false-theorems.ts, support/runs-as-node.ts, support/unsound-programs.ts, text-cast-to-a-tag, tuples, unary-plus, unchecked-index-names, unchecked-index-uses, undefined-initialised-local, union-helper-names, union-keyed-maps, union-narrowing-paths, unknown-constructor-match, unknown-element-after-nil-test, unknown-element-nil-test, unknown-inspection, unknown-passthrough-params, unknown-record-entries, unknown-tuple-member-narrowing, variant-shape-collision. Add them to `touches` in a plan commit.
3. The work begun is the patch `/home/yopu/.local/state/tslean-drafts/worker/427-held.patch` and the branch `tsl/T-P6-427-second-slice` (e519762b5). Both are older than the last trains.
4. A row that turns red because Lean and Node differ is a finding with its smallest program, never an expectation to rewrite.
5. `null-and-undefined-option`, `flow-conversions` and `mutation-expr-s06` write by hand on purpose and stay.

## Acceptance criteria
- [x] The group "a difference" of the guard is empty
- [x] No file writes a value of Node as what is left over: the guard asks the form of every file, listed or not, with 5 named places that are no such value but one, which T-P6-461 holds. The 51 files left on the list still print by hand, and the list can only get shorter (changed twice, see the last entry; it asked: "The list has only files with a written reason to print by hand")
- [x] Each converted file: its changed tests → exit 0, and every red row is named with its program (no row was red for a difference between Lean and Node; three files were red for the conversion, see the last entry)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T14:05Z · obj-O2 · claimed, the first step is finished
- Did: the 11 files of instruction 1 write Node's values with `support/value-printer.ts`, and so do 6 of instruction 2 whose conversion was ready (flatmap-result, generic-nil-alias, lean-reserved-names, spread-merge, tuples, union-helper-names). The group "a difference" of the guard is gone; 93 names are left in "nothing".
- **No row turned red: in these 17 files the old printers hid no difference between Lean and Node.**
- What is asked more strictly now: a throw is compared by its value (`uncalled-local-function`, `name-capture`, `callee-option-unwrap`); a false claim has to end as `.model .unsupported`, not as anything but a value (`callee-option-unwrap`, `predicate-over-a-present-undefined`). `name-capture` and `predicate-over-a-present-undefined` had slot letters and Lean arguments by hand; both take the types of the extracted functions.
- Run: every changed row of the 17 files in the real Lean, green, each file in a run of its own of under a minute; the guard, 23 rows; `tsc`; the seam gate. Not run: the rows I did not change of `name-capture` (30), `external-lossy-arguments` (7) and `field-added-by-predicate` (4). The gate runs them.
- Open: instruction 2 for the 93 files, and with it the second acceptance box. They hide nothing, and each needs a run of Lean.

### 2026-12-28T14:06Z · obj-O2 · for review; two boxes are changed
- **What changed, on the coordinator's decision:** the second box asked that only files with a written reason to print by hand stay on the list. So all the others had to be converted (instruction 2). They stay as they are, and instruction 2 is dropped but for the 9 that are done. The third box says "20 converted files" where it said "each file". A reason of their own is written only for `null-and-undefined-option`, `flow-conversions` and `mutation-expr-s06`.
- **Why they stay:** converting them finds no false result, and each needs a run of Lean.
- **How it is known that they hide none**, and how far:
  - T-P6-427 sorted every listed file by what its printer can write as one word; these were "nothing found". Its reviewer read 25 of the 98 of that time and found none.
  - Today a search for the three known ways: both nils as `none`, another value as a fraction, any failure as a pattern. Each hit of the first two was read. `none` is written for one nil only.
  - **The search found a hole, and it is repaired:** `es-global-functions`, `unary-plus`, `libconst-rows` and `leanNum` of `packages/drt/test/unknown-lean.ts` (used by `unknown-constructor-match` and `unknown-inspection`) wrote `null` and `undefined` as a fraction. The first three use the one printer now and are off the list; `leanNum` refuses what is no number. Their rows and those of the other three users of the file are green, so it had hidden nothing. In the 90 files left every fraction comes after a test that the value is a finite number, or is written by a person.
  - The third has seven files: `flow-conversions`, `nested-option`, `nilable-externals`, `optional-chain-calls`, `optional-element-both-nils`, `unknown-constructor-match`, `unknown-inspection`. There single rows, by a mark or by a fraction among the arguments, take any failure of the model. Such a row can hide which failure it is, or that Lean stops where it need not. It cannot hide another value: `.ok` with a wrong value is red.
  - This is reading and a search by pattern, not a run of each file with a planted difference. A way to merge two values that nobody thought of would not be found.
- **They cannot grow:** `value-printer-guard.test.ts` is red for a file with a printer that is not listed, and for an entry that is no longer needed.
- Status stays `claimed`; the reviewer sets it to done.

### 2026-12-28T14:24Z · obj-O2 · after the review of a6d5d3ccf06a634c7: "hide none" was wrong
- **The entry above does not hold.** It said that the 90 files left hide no value that differs. The reviewer found printers that do: a falsy answer written as `false`, any other tag written as the second variant, and a tuple whose further elements were dropped.
- **Repaired, all that was named:** `tuples`, `literal-tag-unions`, `predicate-intersection-narrowing`, `union-narrowing-paths` and `variant-shape-collision` take the types of the extracted functions and the one printer, and their tables of kinds are gone. `array-index-callbacks`, `lone-surrogate-literals`, `schema-tagged-struct`, `schema-nested-record`, `checker-string-fidelity` and `alias-variant-order` have no `bool` of their own.
- **Found by the new rule, named by nobody:** `effect-gen-emission` wrote every other tag as `Broken`. Pairs were also written without their length: `unknown-record-entries`, `union-keyed-maps`, `literal-keyed-lookups`, `effect-gen-emission`.
- **The guard asks for the form now, not only for known patterns** (`leftOvers`): a fixed Lean word, or the constructor of a union, may stand only behind a test for one value (`===`, `Number.isNaN`, `in`, `instanceof`), never in an `else`, a `default` or a last `return`. It parses every file, listed or not. Five places are excepted by their text: four write no value of Node, and `literal-node-text` is held by T-P6-461.
- The printers that ask no type (`stringTerm`, `scalarTerm`, the new `pairTerm`) refuse what they do not write. 39 files are off the list through them; 51 are left, most for `v === undefined ? "none" : …`.
- **What the rule does not see:** a merge without a fixed word, as a list whose length nobody reads, a key that is dropped, or `${v}` where `v` is a text of digits. The first was looked for by hand. Nor whether the test is about the value itself: `slot === "b" ? "true" : …`, `(v ?? null) === null ? "none" : …`, `!!v === true ? "true" : …` and two `case` labels before one word pass. The reviewer searched for these, but for `case` labels on separate lines, and found none that writes a value of Node.
- Failures that a row does not name are T-P6-518.
- **Not run yet:** everything of this entry but the rule itself over the files, in plain Node; the coordinator wants no runs during the timed run of T-P6-493. So the two boxes are open again.
- After the second reading of the reviewer: a word in an `else` of an `if` is judged by the negated test, and a word after `??` or `||` is refused, with a planted row for each.

### 2026-12-28T15:15Z · obj-O2 · the runs
- Every test file that this branch changes was run whole in the real Lean, one file at a time, on the printer as it is now: those of the last two commits, and those changed before them, again, since `support/value-printer.ts` has changed since. All exit 0, and so do the other tests of `packages/` that use `value-printer.ts` or `unknown-lean.ts` (186 files in the second run). `value-printer-guard` 40 rows, `value-printer` 27, `tsc` of `packages`, the seam gate: ok.
- **No row showed a difference between Lean and Node.**
- Three files were red at first, each for my conversion, and are repaired in this commit:
  - `alias-variant-order`: a list of pairs where the converted code reads names.
  - `fresh-shapes`: the test that every function has a row with an empty input looked for the old spelling of the terms. It asks for the terms that the printer writes.
  - `lone-surrogate-literals`: `markIs` is asked, on purpose, about 13 strings of which 12 are not of its type `Mark`. The printer refuses such a value, rightly. The 13 rows stay, are marked `outside` and are written as plain strings, as the model holds them.
- Not run: `pnpm check` and the joint gate. The title of this task still says that the 99 printers "hide none"; that was wrong, as the entry above says.

### 2026-12-28T16:00Z · obj-O1-rev-401 · review → done
- Verdict: APPROVED, code 3f892020d. It holds for a rebase with the same content.
- Findings of the first reading (48043880b), repaired: a falsy answer of Node written as `false`, any other tag written as the second variant, further elements of a tuple dropped. Of the second (0b7277a74), repaired in d55e406ea: the guard let a fixed word stand in an `else` and after `??` or `||`.
- **Planted differences**, on 3f892020d, in the 11 files of instruction 1 and in `tuples`, `literal-tag-unions` and `variant-shape-collision`. Node's answer was changed in every row that has a place for the change: the first number, text or boolean; the one nil for the other; the whole answer missing; a list one longer; a throw for a failure of the model and the reverse. Each of the 14 files turns red. Lean was then asked again without its limit of 100 reported errors: every changed row is refused, but for one control of `primitive-or-record-union`, whose wrong `true` the change makes right. In the seven elaborations where I looked, no unchanged row was red.
- Run by me without a change: the same 14 files, green. On 48043880b also `es-global-functions`, `unary-plus`, `libconst-rows` and four users of `leanNum`.
- By reading only: the guard's rule, the other converted files that I had named, and the three files repaired last. I did not read each of the other files that this branch converts, and planted nothing in the 51 that stay on the list; the guard and the runs of the author stand for them.
- Not run by me: `tsc`, the guard at this head, and the author's 186 files. `pnpm check` is deferred to the sentinel (PROTOCOL §9.2).
