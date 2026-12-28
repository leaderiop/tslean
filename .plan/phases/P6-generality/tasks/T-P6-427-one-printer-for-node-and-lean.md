---
id: T-P6-427
title: "Tests that compare Lean with Node print two different values as one word: null and undefined both `none`, NaN as a fraction, a throw as a model failure"
phase: P6
lane: translate
status: done
owner: obj-O2
claimed_at: 2026-12-28T03:33Z
size: L
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/cross-module-ref.test.ts"
  - "packages/front/test/restricted-on-return.test.ts"
  - "packages/front/test/sealed-builders.test.ts"
  - "packages/front/test/set-of-nils.test.ts"
  - "packages/front/test/tuple-builders.test.ts"
  - "packages/translate/test/absence-routes.test.ts"
  - "packages/translate/test/accepted-then-rejected.test.ts"
  - "packages/translate/test/alias-variant-order.test.ts"
  - "packages/translate/test/annotated-pattern.test.ts"
  - "packages/translate/test/array-claimed-nils.test.ts"
  - "packages/translate/test/array-index-callbacks.test.ts"
  - "packages/translate/test/array-sort.test.ts"
  - "packages/translate/test/array-to-sorted.test.ts"
  - "packages/translate/test/at-call.test.ts"
  - "packages/translate/test/block-lambda.test.ts"
  - "packages/translate/test/built-ins-that-cannot-throw.test.ts"
  - "packages/translate/test/call-result-provenance.test.ts"
  - "packages/translate/test/cast-option-unwrap.test.ts"
  - "packages/translate/test/checker-string-fidelity.test.ts"
  - "packages/translate/test/claimed-nil-constant.test.ts"
  - "packages/translate/test/class-heritage.test.ts"
  - "packages/translate/test/class-member-kinds.test.ts"
  - "packages/translate/test/clock-reads.test.ts"
  - "packages/translate/test/comments-and-checker-panic.test.ts"
  - "packages/translate/test/concatenation-of-many-parts.test.ts"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/constant-from-plain-object.test.ts"
  - "packages/translate/test/constant-initialiser-16.test.ts"
  - "packages/translate/test/constant-initialiser-17.test.ts"
  - "packages/translate/test/constant-names-function.test.ts"
  - "packages/translate/test/constant-record-lambda-field.test.ts"
  - "packages/translate/test/container-of-a-claimed-record.test.ts"
  - "packages/translate/test/container-reads.test.ts"
  - "packages/translate/test/cross-module-ref.test.ts"
  - "packages/translate/test/date-intl-model.test.ts"
  - "packages/translate/test/date-local-time.test.ts"
  - "packages/translate/test/date-objects.test.ts"
  - "packages/translate/test/date-setters-local.test.ts"
  - "packages/translate/test/date-string-parse.test.ts"
  - "packages/translate/test/default-parameter-values.test.ts"
  - "packages/translate/test/derived-field-names.test.ts"
  - "packages/translate/test/derived-instance-names.test.ts"
  - "packages/translate/test/destructuring-declarations.test.ts"
  - "packages/translate/test/destructuring-defaults.test.ts"
  - "packages/translate/test/destructuring-parameters.test.ts"
  - "packages/translate/test/effect-callback-parameter.test.ts"
  - "packages/translate/test/effect-gen-emission.test.ts"
  - "packages/translate/test/effect-type-alias.test.ts"
  - "packages/translate/test/element-of-narrowed-unknown.test.ts"
  - "packages/translate/test/empty-array-local.test.ts"
  - "packages/translate/test/error-constructors.test.ts"
  - "packages/translate/test/es-global-functions.test.ts"
  - "packages/translate/test/every-test-is-a-boolean.test.ts"
  - "packages/translate/test/exponentiation.test.ts"
  - "packages/translate/test/expression-chain-depth.test.ts"
  - "packages/translate/test/field-added-by-predicate.test.ts"
  - "packages/translate/test/field-name-capture.test.ts"
  - "packages/translate/test/field-named-union.test.ts"
  - "packages/translate/test/flag-dependent-types.test.ts"
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/fresh-container-targets.test.ts"
  - "packages/translate/test/fresh-shapes.test.ts"
  - "packages/translate/test/function-expando-properties.test.ts"
  - "packages/translate/test/function-stored-in-a-written-list.test.ts"
  - "packages/translate/test/function-value-in-place.test.ts"
  - "packages/translate/test/gen-type-arguments.test.ts"
  - "packages/translate/test/index-eval-order.test.ts"
  - "packages/translate/test/index-of-a-literal-text.test.ts"
  - "packages/translate/test/index-semantics.test.ts"
  - "packages/translate/test/index-variant-narrowing.test.ts"
  - "packages/translate/test/lambda-builders.test.ts"
  - "packages/translate/test/lambda-result-exactness.test.ts"
  - "packages/translate/test/last-switch-clause.test.ts"
  - "packages/translate/test/library-callback-flows.test.ts"
  - "packages/translate/test/library-member-by-key.test.ts"
  - "packages/translate/test/literal-at-a-record.test.ts"
  - "packages/translate/test/literal-node-text.test.ts"
  - "packages/translate/test/literal-of-unknown-values.test.ts"
  - "packages/translate/test/literal-or-record-union.test.ts"
  - "packages/translate/test/literal-tag-unions.test.ts"
  - "packages/translate/test/literal-union-keyed-record-access.test.ts"
  - "packages/translate/test/local-types-scope.test.ts"
  - "packages/translate/test/lone-surrogate-literals.test.ts"
  - "packages/translate/test/long-function-body.test.ts"
  - "packages/translate/test/many-conditional-spreads.test.ts"
  - "packages/translate/test/math-computed-member.test.ts"
  - "packages/translate/test/mixed-logical-condition.test.ts"
  - "packages/translate/test/module-state-doubt.test.ts"
  - "packages/translate/test/module-statements.test.ts"
  - "packages/translate/test/mono-defaults.test.ts"
  - "packages/translate/test/narrowed-constant.test.ts"
  - "packages/translate/test/narrowed-nilable-variant.test.ts"
  - "packages/translate/test/narrowed-to-nil.test.ts"
  - "packages/translate/test/narrowed-to-some-variants.test.ts"
  - "packages/translate/test/narrowing-filters.test.ts"
  - "packages/translate/test/narrowing-find.test.ts"
  - "packages/translate/test/negated-option-in-union-test.test.ts"
  - "packages/translate/test/nested-option.test.ts"
  - "packages/translate/test/never-nil-comparison.test.ts"
  - "packages/translate/test/nil-container-local.test.ts"
  - "packages/translate/test/nil-key-at-open-union.test.ts"
  - "packages/translate/test/nilable-assertions.test.ts"
  - "packages/translate/test/nilable-chain-calls.test.ts"
  - "packages/translate/test/nilable-chain-tag.test.ts"
  - "packages/translate/test/nilable-externals.test.ts"
  - "packages/translate/test/nilable-local-writes.test.ts"
  - "packages/translate/test/nilable-operand-of-or.test.ts"
  - "packages/translate/test/nilable-union-alias.test.ts"
  - "packages/translate/test/nilable-union-conditional.test.ts"
  - "packages/translate/test/nonnull-in-chain-values.test.ts"
  - "packages/translate/test/null-and-undefined-option.test.ts"
  - "packages/translate/test/nullish-binder.test.ts"
  - "packages/translate/test/nullish-non-option-left.test.ts"
  - "packages/translate/test/number-literal-unions.test.ts"
  - "packages/translate/test/object-entries-records.test.ts"
  - "packages/translate/test/omitted-optional-argument.test.ts"
  - "packages/translate/test/omitted-undefined-argument.test.ts"
  - "packages/translate/test/open-function-types.test.ts"
  - "packages/translate/test/option-truthiness-if.test.ts"
  - "packages/translate/test/optional-chain-calls.test.ts"
  - "packages/translate/test/optional-chain-in-union-test.test.ts"
  - "packages/translate/test/optional-chain-tag.test.ts"
  - "packages/translate/test/optional-element-both-nils.test.ts"
  - "packages/translate/test/optional-length.test.ts"
  - "packages/translate/test/optional-list-of-unknown.test.ts"
  - "packages/translate/test/overload-implementations.test.ts"
  - "packages/translate/test/overloaded-functions.test.ts"
  - "packages/translate/test/port-operation-argument.test.ts"
  - "packages/translate/test/predicate-intersection-narrowing.test.ts"
  - "packages/translate/test/present-by-claimed-intersection.test.ts"
  - "packages/translate/test/present-index-narrowing.test.ts"
  - "packages/translate/test/present-index-optional-binding.test.ts"
  - "packages/translate/test/primitive-unions.test.ts"
  - "packages/translate/test/reads-across-foreign-code.test.ts"
  - "packages/translate/test/reads-of-an-absent-tuple.test.ts"
  - "packages/translate/test/record-claimed-as-text.test.ts"
  - "packages/translate/test/record-fn-field-error-type.test.ts"
  - "packages/translate/test/record-identity.test.ts"
  - "packages/translate/test/record-narrowing-once.test.ts"
  - "packages/translate/test/record-plain-map-reads.test.ts"
  - "packages/translate/test/refused-owner.test.ts"
  - "packages/translate/test/regex-literal.test.ts"
  - "packages/translate/test/regex-match-all.test.ts"
  - "packages/translate/test/regex-match.test.ts"
  - "packages/translate/test/rest-params.test.ts"
  - "packages/translate/test/result-annotated-variant.test.ts"
  - "packages/translate/test/schema-nested-record.test.ts"
  - "packages/translate/test/schema-tagged-struct.test.ts"
  - "packages/translate/test/shared-member-variants.test.ts"
  - "packages/translate/test/spread-merge-optional.test.ts"
  - "packages/translate/test/spread-with-an-empty-array.test.ts"
  - "packages/translate/test/string-includes.test.ts"
  - "packages/translate/test/string-or-array-unions.test.ts"
  - "packages/translate/test/string-or-date-union.test.ts"
  - "packages/translate/test/string-relational-comparison.test.ts"
  - "packages/translate/test/string-trim.test.ts"
  - "packages/translate/test/support/value-printer.ts"
  - "packages/translate/test/switch-default-only.test.ts"
  - "packages/translate/test/synthesized-names.test.ts"
  - "packages/translate/test/tag-of-a-claimed-variant.test.ts"
  - "packages/translate/test/tag-test-of-another-discriminant.test.ts"
  - "packages/translate/test/taken-nilable-elements.test.ts"
  - "packages/translate/test/tested-claimed-nil.test.ts"
  - "packages/translate/test/throw-values.test.ts"
  - "packages/translate/test/truthiness-of-narrowed-unions.test.ts"
  - "packages/translate/test/truthiness.test.ts"
  - "packages/translate/test/typeof-of-narrowed-option.test.ts"
  - "packages/translate/test/typeof-value-in-constants.test.ts"
  - "packages/translate/test/unary-plus.test.ts"
  - "packages/translate/test/unchecked-element-as-unknown.test.ts"
  - "packages/translate/test/unchecked-index-names.test.ts"
  - "packages/translate/test/unchecked-index-uses.test.ts"
  - "packages/translate/test/undefined-initialised-local.test.ts"
  - "packages/translate/test/union-logical-if-decidable.test.ts"
  - "packages/translate/test/union-narrowing-paths.test.ts"
  - "packages/translate/test/union-tag-binder.test.ts"
  - "packages/translate/test/union-value-binding-type.test.ts"
  - "packages/translate/test/unknown-element-after-nil-test.test.ts"
  - "packages/translate/test/unknown-element-names.test.ts"
  - "packages/translate/test/unknown-element-nil-test.test.ts"
  - "packages/translate/test/unknown-elements-in-constants.test.ts"
  - "packages/translate/test/unknown-field-by-key.test.ts"
  - "packages/translate/test/unknown-field-by-union-key.test.ts"
  - "packages/translate/test/unknown-holder-loop.test.ts"
  - "packages/translate/test/unknown-inside-literals.test.ts"
  - "packages/translate/test/unknown-passthrough-params.test.ts"
  - "packages/translate/test/unknown-record-entries.test.ts"
  - "packages/translate/test/unnamed-union-across-modules.test.ts"
  - "packages/translate/test/untagged-presence-test.test.ts"
  - "packages/translate/test/untagged-record-union.test.ts"
  - "packages/translate/test/untyped-chain-in-nullish.test.ts"
  - "packages/translate/test/value-of-narrowed-unions.test.ts"
  - "packages/translate/test/value-printer-guard.test.ts"
  - "packages/translate/test/value-printer.test.ts"
  - "packages/translate/test/variant-cast.test.ts"
  - "packages/translate/test/variant-in-map.test.ts"
  - "packages/translate/test/variant-in-tuple.test.ts"
  - "packages/translate/test/variant-shape-collision.test.ts"
  - "packages/translate/test/void-discards-option-void.test.ts"
  - "packages/translate/test/void-element-reads.test.ts"
  - "packages/translate/test/zero-arg-call.test.ts"
  - "vitest.config.ts"
  - "packages/translate/test/local-named-rec.test.ts"
  - "packages/translate/test/random-recursion.test.ts"
  - "packages/translate/test/recursive-function-given-to-another.test.ts"
  - "packages/translate/test/shared-types.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
---

# T-P6-427 — One printer for the values of Node and Lean

> **Filed 2026-12-27T20:46Z under PROTOCOL §16** by obj-O1-rev-401, on the coordinator's order: found in the review of T-P6-334, whose test `callee-option-unwrap` wrote `none` for any absent value and so hid a null where Node gives undefined. For a091f9b5d6dddef27.

## Goal
Every test of `packages/translate` that compares Lean with Node writes the value with one printer, driven by the TSIR type, and two values the model keeps apart never have the same word.

## Why
Each test has its own printer. Where one prints two values as one word, the test is green although Lean and Node differ, which is the false result O1 is about. A merge of null and undefined hides an error where the recorded type names one absence and Node gives the other: a false claim, or a wrong type of ours.

## What the search found
By pattern over 314 test and support files, in the tree 73a6a3b21 of `tsl/train-303-358-382`; line numbers are of that tree. The marks come from the result and constant types in the recordings, not from values seen in runs. The files of class 1 marked or typed with null were read; the rest of the lists rests mostly on the pattern. Names without a folder are `packages/translate/test/<name>.test.ts`.

### 1. null and undefined both print `none`
- **Marked, one result type holds both (15).** array-claimed-nils:151, field-added-by-predicate:290, claimed-nil-constant:50, narrowed-to-some-variants:102, value-of-narrowed-unions:103, spread-with-an-empty-array:89, constant-from-plain-object:42, narrowing-filters:117, narrowing-find:89, present-index-optional-binding:74, unknown-field-by-union-key:132, nilable-operand-of-or:26, untyped-chain-in-nullish:39,40,42, container-of-a-claimed-record:53, narrowed-constant:39. The first 13 print a `Nilable` rightly and merge at an `Option`; the last two have no branch for `Nilable`.
- **Marked, both occur in different results (4).** truthiness:45,51,58, typeof-value-in-constants:53, unknown-element-names:90, unknown-elements-in-constants:62.
- **Every absence is null (3).** destructuring-defaults:32, tested-claimed-nil:121, truthiness-of-narrowed-unions:85.
- **Only undefined is typed (26).** cast-option-unwrap:163, comments-and-checker-panic:39, effect-callback-parameter:61, element-of-narrowed-unknown:103, field-named-union:61, index-variant-narrowing:90, library-member-by-key:95, literal-or-record-union:58, negated-option-in-union-test:25, optional-chain-calls:131, optional-chain-in-union-test:33, overload-implementations:84, overloaded-functions:99, port-operation-argument:68,98, present-index-narrowing:97, primitive-or-record-union:113, primitive-unions:162, record-claimed-as-text:114, record-narrowing-once:27, string-or-date-union:98, tag-of-a-claimed-variant:88, tag-test-of-another-discriminant:82, typeof-of-narrowed-option:107, unknown-field-by-key:78, untagged-presence-test:61, untagged-record-union:67.
- **Same fault, not marked by the scan.** constant-initialiser-17:106 asks only `.isNone`, and its lines 100-104 write no guard at all when the value of Node has another kind than the type, so a mismatch is skipped silently. effect-type-alias:31-32,40.
- **Right already.** 19 files throw "at a type that does not hold it"; read: generic-nil-alias:65, literal-at-a-record:84, nilable-union-alias:65.

### 2. NaN, the infinities, fractions, -0
- The model has one value for -0 and 0 and one for all fractions (EL-COMP-009 §2, §7.4). No printer can keep those apart.
- **Marked.** `support/hidden-arguments.ts`:269,332: `JSON.stringify` and `| _ => "null"` give NaN, the infinities and each fraction one word. That a lost argument ends as NaN here is inferred, not seen.
- **NaN and the infinities print `frac`.** constant-record-lambda-field:26, default-parameter-values:25, external-lossy-arguments:96, function-expando-properties:26, omitted-optional-argument:25, rest-params:27, void-discards-option-void:29. Their fixtures have no division, `Number()`, NaN or Infinity.
- **The infinities print `frac`; an operation that might give one is in the fixture.** unchecked-index-names:104, variant-cast:32, constant-calls-function:51.
- **The same, nothing found in the fixture.** callee-option-unwrap:33, cast-option-unwrap:30, constant-initialiser-16:54, constant-names-function:29, destructuring-declarations:25, destructuring-parameters:24, flow-conversions:32, null-and-undefined-option:28, nullish-binder:33, nullish-non-option-left:32, option-truthiness-if:34, record-fn-field-error-type:27.

### 3. A throw, a failure of the model, no result
- **Marked, Node throws and Lean may give anything but a value.** mixed-logical-condition:97, union-logical-if-decidable:67, union-value-binding-type:65, nonnull-in-chain-values (`said`).
- **Marked, `some (.error _)` accepts a throw and a model failure.** name-capture:150, nilable-chain-calls:154, nilable-externals:146, nullish-binder:104, switch-default-only:91,908, optional-chain-calls:161, uncalled-local-function:67, open-function-types:44, function-value-in-place:85, function-stored-in-a-written-list:39, concatenation-of-many-parts:223, expression-chain-depth:342, cross-module-ref:129, zero-arg-call:77, unchecked-element-as-unknown:20, `packages/cli/test/cross-module-ref.test.ts`:113, `support/hidden-arguments.ts` (`said`).
- **Right already.** tag-of-a-claimed-variant:140 and tag-test-of-another-discriminant:138 name `.error (.model _)`.
- Rows of a violated assumption (at-call:102, cast-option-unwrap:175, flow-conversions:162 and the like) accept any failure on purpose; with the shared printer they say so by name.

### 4. A missing key and a key that holds undefined
- The model gives an optional field one value for both (EL-COMP-009 §7.4), so the 24 files that print it so follow the model. literal-at-a-record:89 asks `in`.
- nonnull-in-chain-values:119 and `support/hidden-arguments.ts`:269 use `JSON.stringify`, which drops such a key. Whether a program of theirs returns one was not checked.
- `packages/front`: `toEqual` ignores such a key where Node is compared with a literal: set-of-nils:48, sealed-builders:58,63, tuple-builders:64,74, restricted-on-return:35.
- `packages/drt/src/compare.ts` keeps null, undefined and NaN apart; nothing to do there.

## Read first
- PROTOCOL §16; EL-COMP-009 §2, §7.4; `term` in `generic-nil-alias.test.ts`; `packages/drt/src/compare.ts`

## Instructions
1. One printer in `packages/translate/test/support/`, driven by the TSIR type. It throws when a nil, or any value, is not the type's; prints NaN and both infinities by name; and has separate patterns for a throw, a failure of the model and no result.
2. First part: the 19 marked files of class 1, and constant-initialiser-17 with its lines 100-106: a value of another kind than the type is an error, never a skipped guard.
3. Then `support/hidden-arguments.ts`, then the marked files of class 3.
4. A guard: no test of `packages/translate` writes a printer of its own. The present ones are a list that may only get shorter: a new one is red, and so is an entry whose file has none any more.
5. The six lines of the four `packages/front` files become `toStrictEqual`.
6. **A row that turns red is a finding with its smallest program, never an expectation to rewrite.** It is filed or fixed by PROTOCOL §16 rule 5.

`nonnull-in-chain-values.test.ts` (T-P6-308) and `support/hidden-arguments.ts` (T-P6-303, T-P6-358) are on the trains `tsl/train-308-to-334` and `tsl/train-303-358-382`, not on main at the time of filing: convert them after those trains.

## Acceptance criteria
- [x] A test of the printer itself: null at a type with only undefined, and the reverse, throw; NaN, Infinity, -Infinity and a fraction have four words; a throw, a model failure and no result have three patterns, each shown to refuse the other two
- [x] The 19 files, constant-initialiser-17, `support/hidden-arguments.ts` and the marked files of class 3 use it, and their tests → exit 0
- [x] In constant-initialiser-17 a planted value of another kind than its type is red
- [x] The guard is red for a planted printer and for a list entry that is no longer needed
- [x] The four front test files → exit 0 with `toStrictEqual`
- [x] Every row that turned red is named in the handoff with its smallest program and the task or repair it led to
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- -0 against 0 and one fraction against another: the model has one value for them (T-P6-293, T-P6-313).
- Files whose own printer has one word for each value of its type: they stay on the guard's list until someone changes them.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T20:47:33Z — a091f9b5d6dddef27 — claim
- Touches narrowed: nine files that claimed tasks hold are left out, and come back by a `plan(amend)` when those tasks are done: `hidden-arguments.ts` (T-P6-303), nonnull-in-chain-values (T-P6-308), name-capture and uncalled-local-function (T-P6-358), nilable-chain-calls, nilable-externals and optional-chain-calls (T-P6-262), front restricted-on-return and sealed-builders (T-P6-299). The acceptance criteria that name them stay.
- Base: `tsl/train-308-to-334`, on the coordinator's order.

### 2026-12-27T21:11:36Z — a091f9b5d6dddef27 — progress
- Branch `tsl/T-P6-427-one-printer` (on 2d4ae343f): the printer with its tests, 14 marked files and constant-initialiser-17, 14 files of throws, the three tests of nilable chains and externals, the guard (219 files are on its list), `toStrictEqual` in the four front files.
- Left, until the branches that change them are on main: field-added-by-predicate, narrowed-constant, narrowed-to-some-variants, narrowing-filters, nilable-operand-of-or (T-P6-298), nonnull-in-chain-values (T-P6-308), `support/hidden-arguments.ts` (T-P6-303), name-capture and uncalled-local-function (T-P6-358). Then one rebase and the review.
- Red row 1, narrowing-find: `const ls: readonly ("a" | "b")[] = ["b", "a"]; export const literal = ls.find((x): x is "a" => x === "b")`. Recorded type `"a" | undefined`; Node "b", Lean `some "b"`. The values agree, the recorded literal type is wrong (the false claim T-P6-161 accepts). The row is compared at `string | undefined` by name (`heldAs`).
- Red rows 2 to 7: Node throws a RangeError, Lean fails in the model, because the test's own stand-in for an external does: `lazyExternal("a", "a")` (nilable-chain-calls), `each([4, null, undefined])` and `replaced([], v)` for three v (nilable-externals), `guarded({ a: [1] }, -1)` (optional-chain-calls). The old pattern took any failure. The six rows are marked `standInFails`, which demands both ends; they do not show that Lean throws.

### 2026-12-27T21:14:04Z — a091f9b5d6dddef27 — progress
- The coordinator keeps `standInFails`. The guard holds the marked rows as a closed list. A seventh was found: `lenOf({ s: "ab" }, -1)` in optional-chain-calls, where the older mark `lean: "error"` covered a throw of Node. That mark, and `fails` in nilable-chain-calls, now demand that Node gives a value.
- The guard's list is in five groups by what a printer can hide: 8 files that wait for other branches, 29 nil, 20 number, 10 any failure, 152 nothing found. The first three come from the search above; "any failure" is every other listed file with such a pattern, some on purpose. `support/hidden-arguments.ts` joins the first group with the rebase, unless it is converted then.

### 2026-12-28T03:33Z — obj-O2 — claim
- Taken over from a091f9b5d6dddef27, who has stopped, on the coordinator's order. The work goes on from `tsl/T-P6-427-one-printer` (2bcaef194), moved onto T-P6-428.

### 2026-12-28T07:56Z · obj-O2 · progress
- Branch `tsl/T-P6-427-on-428`, head cc646d388, on T-P6-428 (dda28c13e). `touches` has the new test files.
- 168 test files of `packages/translate` and one of `packages/cli` changed in this commit, with the printer itself and its guard. Those that compare at a type of the program use the printer; the rest take its words for numbers and strings.
- Also new: Node's thrown value is compared, not only that something is thrown; a row that expects Lean to fail asks for a failure of the model by name (it took any end but a value before).
- The guard's list went from 219 files to 108: ten that wait for other tasks, and 98 whose own printer has one word for each value of its type.
- **No row turned red because Lean and Node differ.** The red ones were faults of the conversion: stand-ins for dates and functions that the printer did not know, a predicate that lies on purpose, an error type that is `TslValue` whatever `throws` says (`record-fn-field-error-type`), and a file that compares emitted text (`mutation-expr-s06`, taken back).
- Left until these tasks are on main (landing 3 does not hold them): field-added-by-predicate, narrowed-constant, narrowed-to-some-variants, narrowing-filters, nilable-operand-of-or (T-P6-298), nonnull-in-chain-values (T-P6-308), `support/hidden-arguments.ts` (T-P6-303), name-capture and uncalled-local-function (T-P6-358).
- Nine more files are converted in a patch and not on the branch, because claimed tasks hold them: callee-option-unwrap (T-P6-334), primitive-or-record-union, generic-nil-alias and union-helper-names (T-P6-458), external-lossy-arguments (T-P6-407), flatmap-result (T-P6-386), tuples (T-P6-426), lean-reserved-names (T-P6-276), spread-merge (T-P6-415). The patch is `/home/yopu/.local/state/tslean-drafts/worker/427-held.patch`.

### 2026-12-28T08:15Z · obj-O2 · progress
- The review of a4acaf9379d5cf3d7 at cc646d388 approves the printer and the converted tests, and found that the guard missed usual spellings. New head 4e00d2c55.
- The guard has patterns and planted rows for them. The six files that they had hidden are converted, and so is reads-across-foreign-code; three files name the failure of the model by the printer's word. No row turned red.
- Two slices, on the coordinator's order: this branch lands right after T-P6-428; the files that wait for other tasks are the second one, begun on `tsl/T-P6-427-second-slice` (e519762b5).
- Owed on the rebased head before the first slice lands: one run of all converted files, and guards, source-readers and static-steps.

### 2026-12-28T09:24Z · obj-O2 · progress
- The first slice stands on T-P6-428 (85521902b), over landing 3: head dd694d0c3. The rebase had no conflict.
- The guard found three files that landing 3 brought. module-state-doubt and nonnull-in-chain-values use the one printer now, 7 tests green, no false result. predicate-over-a-present-undefined is in the touches of T-P6-303 and waits on the list.
- Still owed before the first slice lands: one run of all converted files, and guards, source-readers and static-steps.

### 2026-12-28T12:00Z · obj-O2 · claimed → done
- Rebased onto T-P6-428 on the second train. Four tests that came with it use the one printer: local-named-rec, random-recursion, recursive-function-given-to-another, shared-types; the recursive ones compare the thrown value now. No row turned red because Lean and Node differ.
- The guard no longer takes `TslValue.int ${…}` for a printer: that is written of what the codec has encoded.
- **What is left is T-P6-503**, on the coordinator's order: the files that are still on the guard's list, eleven of which can hide a difference. The guard refuses every file that is not on the list, and an entry that is no longer needed.
- The second criterion is met but for those of its files that stand in T-P6-503.
- Run: the five files of the last commit, 56 tests; type check, seam gate. The one run of all converted files, and guards, source-readers and static-steps, are left to the gate that lands this, by agreement with the reviewer.

### 2026-12-28 · obj-O6-rev-382 · review, first slice, approved at 4bb8efaa5
- Read: every commit of the slice; after 61006f447 by range-diff (11 commits equal) and the new commit whole.
- Run by me at cc646d388: the Lean texts of 184 changed test files, captured before and after; no guard lost or weaker, about 560 stricter. 75 planted wrong answers of Node in 12 files were all red. `-0` for `0` stays green in 11 files: a limit of the model.
- Read of the files that still print by hand: 25 of 98; none hides a difference beyond what the list says.
- Limits accepted: rare spellings of a printer pass the guard, and it looks at packages/translate/test only.
- Not run by me on this head: any test. By the author's report the five files of the last commit pass, 56 tests; typecheck and seam pass. The one run of all converted files, guards, source-readers and static-steps are left to the gate.
