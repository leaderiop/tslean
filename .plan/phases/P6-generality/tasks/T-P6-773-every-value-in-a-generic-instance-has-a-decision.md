---
id: T-P6-773
title: "Every value that a generic instance uses has a decision in the code: a new kind of node or library form without one does not compile"
phase: P6
lane: translate
status: review
owner: obj-O6
claimed_at: "2026-12-31T07:43Z"
size: M
priority: normal
depends_on: [T-P6-767]
human_gate: null
touches:
  - "packages/translate/src/expr/claims.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/expr/conditions.ts"
  - "packages/translate/src/expr/held.ts"
  - "packages/translate/src/expr/type-test.ts"
  - "packages/translate/src/model-run/expr/logic.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/expr/eq.ts"
  - "packages/translate/src/expr/logic.ts"
  - "packages/translate/src/convert.ts"
  - "tests/import-layers-translate.test.ts"
  - "tests/translate-emit-callers-guard.test.ts"
  - "packages/translate/src/instance-nils.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/**"
  - "fixtures/provenance/**"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null
---

# T-P6-773 — Every value in a generic instance has a decision

> **Filed 2026-12-31 under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order. No task and no row owned this.

## Goal
No value in an instance of a generic function is emitted at another Lean type than the one it is read at because nobody thought of the place.

## Why
T-P6-767 converts what an instance reads from the type of its place to the type of the read. `claims.ts#readInInstance` gives that type for the places it names, and `undefined` for all others, which means "as it is". So a place that is missing is emitted, and Lean rejects the text. Three rounds of the review found one each time: a text at an object type, an element read by index, then `slice`, `toSorted`, `at`, `concat` and `reduce`. Probes found them, and probes do not show that none is left.

## Scope
1. The kind of the node: a decision for each `k` of `TsirExpr`, without a default, so that a new kind does not compile until it has one.
2. The library: a decision for each `FormId`, also without a default. It says what the result is made of: a type of its own, the elements of the receiver or of an argument, or what a callback gives. An external has a rule for all, because its members are open.
3. The ways around the one emitter (`expr/emit.ts#emitExpr`): each caller of a part of it is named in a guard, which is red when a new one comes.
4. Each decision that is not "a type of its own" has a row against Node at a narrower type argument. What the decisions show to be wrong is converted, or refused by name.

## Acceptance criteria
- [x] A node kind or a form without a decision is an error of the type check; shown with one of each
- [x] The guard is red for a new caller of a part of the emitter; shown by a change by hand
- [x] Rows for every decision that takes or gives the elements of another value
- [x] The recorded programs whose text changes are counted, with the reason
- [x] Hand-applied mutants of the changed rules are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T10:02Z · obj-O6 · claimed → review
- **Head:** the code is 42c8c3fc3, on 0e988870a (T-P6-767, not on main yet; its approved head 1a340cd25 differs only in the task file).
- **Every node kind:** `claims.ts#givenInInstance` is a switch over each `k` of `TsirExpr`, closed by `assertNever`. A planted kind is an error of the type check (TS2345).
- **Every library form:** `facade.ts#RESULT_FOLLOWS` is typed by `FormId`. It says if the result is its own, the list, one element, joined or flattened. `Array.at` taken out is an error of the type check (TS2741).
- **Ways around the emitter:** `tests/translate-emit-callers-guard.test.ts` names each caller of the six parts of the emitter, with a reason. Planted callers make it red.
- **What the decisions converted:** the loop variable, reads behind `?.`, payloads after a test, a union that lost a variant, literal fields, what `find`, `filter` and the like give, an element that is only a nil, `??` with an option as result, and the default of a destructured field. The two forms the reviewer of T-P6-767 handed over are among them.
- **The refusal of T-P6-774 is gone** (`instance-nils.ts`, its call and its layer): what it refused now gives Node's value. Its fixture is split in `input.ts` and `only-nils.ts`; `refused.ts` keeps lists of `null` and `null | undefined` against `null`.
- **A read that no rule can convert** is refused by name: `TSL-E500 a value stored as a … and read as a …`.
- **Rows:** 75 functions in the seven files of `fixtures/generic-instance-uses`, and 51 in the two of `instance-nils`, compared with Node in Lean. `options.lied` has a false type assertion and must fail the model at 2.
- **Beyond the rows, on this code:** 1,207 results of another agent's generators and 424 of my probes are equal to Node's, none differs. 106 generated declarations did not run (refused by name, or a type that cannot cross to Lean, as a `bigint` or a function) and 98 were outside the comparison. That is no proof that no place is left; the switch and the table are what stops a missing one.
- **Changed texts:** of 569 recorded programs, besides the fixtures of this task and `GenericInstanceTypes/Refused`, 11 modules of 10 programs change. The one reason: a list made of elements that are only a nil is written with its type (`List.map (fun x => none)`).
- **Mutants by hand:** 38 listed. Those that survived at first got a row (`nilable-of`, `none-of`: now killed), or were code that was not needed and is gone. One stays: `absent-both` cannot be reached, because `?.a` with both nils is refused before it. The two of `reduce` have no code any more, the form is "call". The last four ran on 42c8c3fc3, the others on earlier versions of this commit.
- **Still refused, though right in Node:** `===` and `switch` between two kinds, a list claimed by a predicate and handed on as `T` (TSL-E512), elements of a list of `null`, `concat` and `reduce` without a start value at another element type.
- **Ran on 42c8c3fc3:** gate groups `static-steps`, `source-readers`, `guards`, `source-rows`: 0 each; `generic-instance-uses`, `generic-instance-types` and `instance-nils` green; tsc and `check-test-types`. On earlier versions of the commit: facade, `array-claimed-nils`, `nil-container-local`, `claimed-nil-constant`, `narrowed-to-some-variants`.
- **For the hold (wide):** the whole suites, `lean-of-recordings`, throw-free and the generators of the repository. None of them ran here.
