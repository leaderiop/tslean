---
id: T-P6-792
title: "A read of an element that may be `null` has no value: `m.get(k)` and `xs.at(i)` have no model, and `xs[i]`, `r[k]` and `xs.find(f)` are refused"
phase: P6
lane: translate
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-31T20:27Z
size: M
priority: normal
depends_on: [T-P6-786, T-P6-788]
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/translate/src/expr/optional-chain.ts"
  - "packages/translate/src/expr/index-read.ts"
  - "packages/translate/src/expr/plain-object.ts"
  - "packages/translate/src/expr/lib-call.ts"
  - "packages/translate/src/expr/rebinding.ts"
  - "packages/translate/src/expr/element-narrowing.ts"
  - "packages/translate/src/expr/absentable.ts"
  - "packages/translate/src/expr/tuple.ts"
  - "packages/translate/src/expr/claims.ts"
  - "packages/tsir/test/builtins-forms.test.ts"
  - "packages/tsir/test/map-get-form.test.ts"
  - "packages/tsir/test/mutation-forms.test.ts"
  - "packages/translate/test/element-that-may-be-null.test.ts"
  - "packages/translate/test/fixtures/element-that-may-be-null/**"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "packages/translate/test/narrowing-find.test.ts"
  - "packages/translate/test/nested-option.test.ts"
  - "packages/translate/test/nonnull-in-chain.test.ts"
  - "packages/translate/test/null-and-undefined-option.test.ts"
  - "packages/translate/test/fixtures/element-that-may-be-null-refused/**"
  - "packages/translate/test/map-get-interpreted.test.ts"
  - "packages/translate/test/fixtures/map-get-interpreted/**"
  - "packages/translate/test/fixtures/narrowing-find/**"
  - "packages/front/test/fixtures/null-and-undefined-option/**"
  - "packages/translate/test/reads-of-an-absent-tuple.test.ts"
  - "packages/translate/test/fixtures/reads-of-an-absent-tuple/**"
  - "packages/translate/test/present-by-claimed-intersection.test.ts"
  - "packages/translate/test/fixtures/present-by-claimed-intersection/**"
  - "packages/translate/test/optional-element-both-nils.test.ts"
  - "packages/translate/test/fixtures/optional-element-both-nils/**"
  - "packages/translate/test/nilable-assertions.test.ts"
  - "packages/translate/test/nilable-externals.test.ts"
  - "packages/translate/test/record-plain-map-reads.test.ts"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "vitest.config.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/changes/CCR-EL-795.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-795
---

# T-P6-792 — A read of an element that may be `null` has no value: `m.get(k)` and `xs.at(i)` have no model, and `xs[i]`, `r[k]` and `xs.find(f)` are refused

T-P6-312 is no dependency (2027-01-01): it only adds located entries of realm assumption 5 at a `try`, and no rule or test here reads them; the order was for `spec/components/007-ownership-tier1.md` and `vitest.config.ts` alone, which a rebase joins.

> **Filed 2026-12-31T20:01Z under PROTOCOL §16** (O8) by obj-O7-rev-421, by order of the coordinator. Found by the random programs of a4acaf9379d5cf3d7, who reviews it.

## Goal
A read that gives an element or `undefined` has the value of Node when the element may be `null`: a stored `null` stays `null`, and a missing key or index is `undefined`.

## Why
```ts
const m = new Map<string, number | null>([["a", null]])
m.get("a") // null
m.get("x") // undefined
```
The rows give `Option (Option W)`. `Option.join` would make the two one value, so the reads are kept out: no wrong value, but none at all.

## Measured on f0142e484 (main 4625d1c20 with T-P6-788)
Element types: `number`, `string`, `boolean`, `1 | 2`, a record and a list, each `| null`; an alias of one; `number | null | undefined`. The result is the same for all of them:

| read | with `null` | `number \| undefined`, `number` |
| --- | --- | --- |
| `xs.at(i)`, `m.get(k)` with a text or a number key | accepted, an external with no model; the report announces it | modelled |
| `xs[i]`, `r[k]` of a `Record`, `xs.find(f)` | extracted, refused by the translator, TSL-E500 | modelled |

An element type of `null` alone is refused by the front end (TSL-E103).
The front end types the read rightly (`option`, `none: "both"`), and Lean has the carrier of the three values, `TsLean.Nilable`. The join is written too, for `pop` and `shift` of a local builder: `joinTaken` in `rebinding.ts` (T-P6-138).

## Read first
- `packages/translate/src/expr/optional-chain.ts`: `elementOptionOf`, `flattenOption`; `rebinding.ts`: `joinTaken`
- `packages/tsir/src/builtins/forms.ts`: `mapGetRejection`, `Array.at`

## Instructions
1. One function joins the element's own nil and the missing one, for every read: `undefined` with `undefined` is one value, `null` with `undefined` is a `Nilable`. `joinTaken` becomes that function; no second copy.
2. The guards of the two forms and the refusals for `xs[i]`, `r[k]` and `find` go. An option of an option stays refused.
3. The same reads in a module constant, which the model run computes.
4. On an optional chain (`o?.xs[i]`, `o?.m.get(k)`), an absent receiver gives `undefined`. A case that cannot be written is refused by name.
5. The Lean text of every program that builds today stays the same.

## Acceptance criteria
- [x] a row for each read and each element type of the table, equal to Node, red before: a stored `null`, a stored `undefined`, a value, a missing key or index
- [x] rows for what is done with the result: `=== null`, `=== undefined`, `== null`, `??`, `typeof`, narrowed and returned, and `find` with a type predicate
- [x] rows for nested containers (`Map` of lists, list of records with such a field) and for a module constant
- [x] Hand-applied mutants of each changed rule are killed
- [x] the random programs of the reviewer give no other value than Node
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `findLast`, and `pop` and `shift` in the forms that have no model today: they have none for a list of `number` either.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T21:45Z · obj-O7-rev-421 · in-progress → review (head c5a9d0db6)
- **Did:** `xs[i]`, `xs.at(i)`, `xs.find(f)`, `m.get(k)` and `r[k]` over elements `T | null` or `T | null | undefined` have Node's value, plain and through `?.`; so has `t?.[0]` of a member that may be `null`. The read is a `TsLean.Nilable`: a stored `null` stays `null`, and what is not there is `undefined`. One function joins, `flattenOption` in `optional-chain.ts`; `pop` and `shift` use it too. `withNilsOf` in `absentable.ts` takes a read to the nils that the checker left; a nil that the type leaves out is a model failure.
- **Look here first:** `elementRead` in `claims.ts` (its own commit). An instance of a generic function at `T = number | null` was read with `undefined` only, and ended in a model failure on a stored `null`.
- **Rows:** `element-that-may-be-null.test.ts`: 98 functions, each at 4 arguments, equal to Node in real Lean, with no external left; the refused forms are listed by name beside them. The refused reads in five older tests are now rows with values: `reads-of-an-absent-tuple`, `optional-element-both-nils`, `present-by-claimed-intersection`, `record-plain-map-reads`, `nested-option`.
- **Lean text that changes** (4,415 files of all recorded programs, before and after, with the numbers of the temporaries left out). Each definition reads from a list, a map, an object or a tuple that may hold `null`; no other definition changes:
  - Refused before: `nullFind` (`unsound-programs/src/t427.ts`; it now stops in the model, because its claim is false); `nilMember`, `nullMember`, `nullNarrowed` (`reads-of-an-absent-tuple`); `chainedNull` (`present-by-claimed-intersection`); `nilElements`, `nullElements`, `nullValues` (`optional-element-both-nils`).
  - An external without a model before: `atBoth`, `isNull`, `isUndefined`, `mget`, `narrowed`, `orDefault`, `plainAt`, `plainGet`, `point` (`nilable-externals`); `bangAt`, `bangGet`, `castAt`, `castGet` (`nilable-assertions`); `idxNull`, `mapGetNull` (`null-undef`). Their 9 declarations of `at` and `Map.get` are gone from `External.lean`.
  - Not in that comparison: the fixtures that this branch edits after it, and what the merge of main brought.
- **Hand mutants:** 10, all killed. One survived at first (a kept name whose type has no nil took a stored `null` for an absent element); its row is `nullElementHeld` in `present-by-claimed-intersection`.
- **Still refused, by name:** of a value that may be `null` or `undefined`, `typeof x === "number"`, `x === value` and `o?.f` of a field that may be `null`; `t?.[k]` of a member that is only `null`. In a generic function at such a `T` the front end refuses most reads where `undefined` stands beside `T` (TSL-E123, TSL-E246). None is a first or only cause in the five real programs that are judged: `.plan/reports/P6-open-task-uses/README.md`.
- **Runs on c5a9d0db6** (main 4ef5eafc1 merged): packages typecheck clean; `record-tsir --check` 601 recordings; the new test and seven others that this touches, 61/61; `guards`, `static-steps`, `test-lists` green.
- **Runs before that merge:** the light suites of translate and tsir 5999; 19 test files that name a nil, 242; 18 Lean tests, 161 of 163; `source-rows` 86; `source-readers` 375 of 376. The reds:
  - `nested-option` held the old refusal; corrected, green.
  - `gates-on-the-repository` ended at its limit of 100 s under load; alone 8/8.
  - **Still red here:** `hidden-arguments-end-to-end`, four programs with `Object.groupBy`. That is the known red of T-P6-786; its repair is 151fbdb4a on `tsl/P-R786`, not in this branch.
- **Not run:** `pnpm check` (the sentinel), `gate-readers`, and the full front and Lean suites.
- **Next:** the review by a4acaf9379d5cf3d7. The branch holds T-P6-786 and lands after it and after T-P6-312; then I rebase and run `record-tsir --check` again.

### 2026-12-31T22:08Z · obj-O7-rev-421 · review → review (change requested by a4acaf9379d5cf3d7; head de1a1b317)
- **The fault:** a read narrowed to only `null` or only `undefined`, of an element `T | null | undefined`, gave Lean text that does not compile. `withNilsOf` made an `Option` of it, and `narrowedNil` matched a `TsLean.Nilable`. No value was wrong.
- **Did:** at such a type `withNilsOf` leaves the `TsLean.Nilable`. A tuple member that may hold both goes the same way.
- **Rows:** 30 more in `element-that-may-be-null.test.ts` (128 now), red without the repair: each nil, plain and through `?.`, in a local, in a test, returned and given straight to a function. TypeScript narrows no call, so `at`, `find` and `Map.get` have one row each, for a local.
- **Refused by name, as before this task:** `r["a"]` narrowed to one nil (a row), and `c[0] ?? 5` where `c[0]` is only a nil (TSL-E512, no row).
- **Runs on de1a1b317:** 19 test files around the change, 142/142; packages typecheck and `check-test-types` clean.
- **Next:** the review; then the rebase onto T-P6-786 and T-P6-312, `record-tsir --check`, and one whole run of the suites of translate and tsir on that head (PROTOCOL §9.2).

### 2026-12-31T22:24Z · obj-O7-rev-421 · review (the reviewer accepts the code at de1a1b317; one limit added)
- **Stays limited:** in a generic function at `T = number | null`, `c[i]!` on a stored `null` ends in a model failure, as in `if (c[i] !== undefined) return f(c[i]!)`. `!` takes `null` out of the type too, so the rule is right; but people write it there only against `undefined`, and Node passes the `null` on. No value is wrong.
- **From the reviewer:** random programs against Node, none different: 110,160 and 124,480 cases on 23605653b, 122,240 on de1a1b317.
- **Next:** `done` when the rebased head has the whole suites of translate and tsir green.

### 2027-01-01T01:37Z · obj-O1 (reviewer) · review → done (228fca16a)
- **Same code as reviewed:** the four source commits have the same patch ids as those that I read before the rebase.
- **Random programs against Node, on 228fca16a:** 56,680 cases of the earlier families, and 7,320 of a new family of 462 programs that read the array of a regular expression match. None gives another value. Programs that read a RegExp match array where T-P6-356 gives no value stop there, as that task states.
- **Whole suites on 228fca16a**, run by landing place 2 in its gate, not by me: translate 5,831 of 5,831, tsir 2,707 of 2,707, front 22,759 of 22,759, cli 3,045 of 3,045, smt 446 of 446, drt 1,114 passed and 1 skipped. No red. The gate also found every recording fresh.
- **Limits that stay:** those of the two entries of 22:08Z and 22:24Z.
- **Not run:** `pnpm check` (the sentinel).
