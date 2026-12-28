---
id: T-P6-427
title: "Tests that compare Lean with Node print two different values as one word: null and undefined both `none`, NaN as a fraction, a throw as a model failure"
phase: P6
lane: translate
status: claimed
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
  - "packages/translate/test/array-claimed-nils.test.ts"
  - "packages/translate/test/claimed-nil-constant.test.ts"
  - "packages/translate/test/concatenation-of-many-parts.test.ts"
  - "packages/translate/test/constant-from-plain-object.test.ts"
  - "packages/translate/test/constant-initialiser-17.test.ts"
  - "packages/translate/test/container-of-a-claimed-record.test.ts"
  - "packages/translate/test/cross-module-ref.test.ts"
  - "packages/translate/test/expression-chain-depth.test.ts"
  - "packages/translate/test/field-added-by-predicate.test.ts"
  - "packages/translate/test/function-stored-in-a-written-list.test.ts"
  - "packages/translate/test/function-value-in-place.test.ts"
  - "packages/translate/test/mixed-logical-condition.test.ts"
  - "packages/translate/test/narrowed-constant.test.ts"
  - "packages/translate/test/narrowed-to-some-variants.test.ts"
  - "packages/translate/test/narrowing-filters.test.ts"
  - "packages/translate/test/narrowing-find.test.ts"
  - "packages/translate/test/nilable-chain-calls.test.ts"
  - "packages/translate/test/nilable-externals.test.ts"
  - "packages/translate/test/nilable-operand-of-or.test.ts"
  - "packages/translate/test/nullish-binder.test.ts"
  - "packages/translate/test/open-function-types.test.ts"
  - "packages/translate/test/optional-chain-calls.test.ts"
  - "packages/translate/test/present-index-optional-binding.test.ts"
  - "packages/translate/test/spread-with-an-empty-array.test.ts"
  - "packages/translate/test/support/value-printer.ts"
  - "packages/translate/test/switch-default-only.test.ts"
  - "packages/translate/test/truthiness.test.ts"
  - "packages/translate/test/typeof-value-in-constants.test.ts"
  - "packages/translate/test/unchecked-element-as-unknown.test.ts"
  - "packages/translate/test/union-logical-if-decidable.test.ts"
  - "packages/translate/test/union-value-binding-type.test.ts"
  - "packages/translate/test/unknown-element-names.test.ts"
  - "packages/translate/test/unknown-elements-in-constants.test.ts"
  - "packages/translate/test/unknown-field-by-union-key.test.ts"
  - "packages/translate/test/untyped-chain-in-nullish.test.ts"
  - "packages/translate/test/value-of-narrowed-unions.test.ts"
  - "packages/translate/test/value-printer-guard.test.ts"
  - "packages/translate/test/value-printer.test.ts"
  - "packages/translate/test/zero-arg-call.test.ts"
  - "vitest.config.ts"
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
- [ ] A test of the printer itself: null at a type with only undefined, and the reverse, throw; NaN, Infinity, -Infinity and a fraction have four words; a throw, a model failure and no result have three patterns, each shown to refuse the other two
- [ ] The 19 files, constant-initialiser-17, `support/hidden-arguments.ts` and the marked files of class 3 use it, and their tests → exit 0
- [ ] In constant-initialiser-17 a planted value of another kind than its type is red
- [ ] The guard is red for a planted printer and for a list entry that is no longer needed
- [ ] The four front test files → exit 0 with `toStrictEqual`
- [ ] Every row that turned red is named in the handoff with its smallest program and the task or repair it led to
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- -0 against 0 and one fraction against another: the model has one value for them (T-P6-293, T-P6-313).
- The files of the lists that are not marked: they stay on the guard's list until someone changes them.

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
