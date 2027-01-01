---
id: T-P6-339
title: "`JSON.stringify(x)` of a union of texts or of scalars is refused as a value that is not exact: `x: \"a\" | \"b\"`, `x: string | number`"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2027-01-01T01:33Z
size: S
priority: normal
depends_on: [T-P6-297, T-P6-301]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/stringify-union-of-scalars.test.ts"
  - "packages/front/test/fixtures/stringify-union-of-scalars/**"
  - "packages/translate/test/stringify-union-of-scalars.test.ts"
  - "packages/translate/test/fixtures/stringify-union-of-scalars/**"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/test/mutation-forms.test.ts"
  - "packages/translate/src/adapters/json.ts"
  - "packages/translate/test/adapter-json.test.ts"
  - "packages/front/test/adapter-json.test.ts"
  - "packages/front/test/json-stringify-absent.test.ts"
  - "packages/translate/test/mutation-convert-json.test.ts"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "vitest.config.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/changes/CCR-EL-807.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-807
---

# T-P6-339 — exactness of a union of scalars

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf193-impl-T-P6-301, from the review of T-P6-301. No wrong value: a refusal of a fact.

## Goal
A value whose type is a union of texts, or of scalars, has no key, so a reflective operation on it is exact.

## Why
```ts
export function f(x: "a" | "b"): string { return JSON.stringify(x) }                                    // TSL-E305
export function g(x: string | number): string { return JSON.stringify(x) }                              // TSL-E305
export function h(x: "a" | "b"): string { return JSON.stringify(x, (k: string, v: string) => v) }        // TSL-E305
export function i(x: "a" | "b" | null): string { return JSON.stringify(x, (k: string, v: string | null) => v) } // TSL-E305
```

"Reflective operation on l:x, whose runtime key set is not provably the static type". `x: string` and `x: 1 | 2` pass. `ownership/exact.ts` asks `isPrimitiveType`, which reads the kind of the type and answers `false` for a `ref`, also where its declaration is an `enum` or a `typeofUnion` whose members are all scalars. T-P6-301 makes its own rule accept `h` and `i`; this one still refuses them.

## Read first
- `packages/front/src/ownership/exact.ts`: each use of `isPrimitiveType` (`flowExact`, `nestedExact`, the pair test of the retyping)
- `packages/tsir/src/decls.ts`: `isPrimitiveType`, `memberKindOf`

## Instructions
1. Red first: the four functions, a field and an element of such a type inside a record or a list, an alias, and a union with a record or a list member (which must stay judged as it is).
2. One reading of "this type holds only scalars" by the declaration, at every use in the file, not at the operand only.
3. Then see what the form of `JSON.stringify` and the translator do with such an operand: emitted and right in Lean against Node, or a located refusal.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/stringify-union-of-scalars.test.ts packages/translate/test/stringify-union-of-scalars.test.ts` → exit 0, red before the fix
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The replacer of `JSON.stringify` (T-P6-301).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T02:41Z · obj-O1 · handoff
- **Rule.** A value has no key that its type hides where its type is a primitive, a union of texts, or a union whose members all are such, also under a nil (`hasNoKeys` in `exact.ts`). Every use in the file asks it. In the test of a pair only the source is asked: a record that flows into `string | number` by a cast is not made exact by that.
- **The form.** `JSON.stringify` of a union that `typeof` tells apart is modelled: one encoder for each member (`JsonShape` `union` in `forms.ts`, a `match` in `adapters/json.ts`). It was an external before. CCR-EL-807, specs 007 and 011.
- **What the coordinator asked.** `NaN` and the infinities give `null`, `-0` gives `0`, a lone surrogate gives its escape, `undefined` beside the union gives `null` in a list and no key in a record: each as in Node. An operand that may itself be `undefined` stays refused (TSL-E214), since the result is then no text.
- **Limits, all refused or external.** A union with a list that is not made by the function stays TSL-E305; one with `bigint` is an external; `1 | 2 | "s"` has no TSIR type (TSL-E103).
- **Against Node in Lean.** Two random families, four seeds, no value different: 5122 cases, and 6215, 6335 and 5695 of the second one. The rest stops in the model (numbers that are no safe integers, an external).
- **Mutants by hand:** 18, all killed: 17 by the tests of this task, `pair: either` by `ownership-exact` and `spread-with-an-empty-array`.
- **Older rows changed.** `textUnion` in `json-stringify-absent` was an external and has the form now; the texts of one message in `mutation-convert-json`.
- **Checks on 47db50560:** 65 related test files ran before the last rows, 3662 tests passed and 7 were red, each an older row that says the old answer and is changed since; the touched files are green (203 tests). All 604 recordings, goldens, corpus, `static-steps`, `source-readers`.
- **Left to the landing place** (the rule of 2027-01-01): `packages/front`, `packages/translate`, `packages/tsir` whole, then `packages/cli`, `packages/drt` and `pnpm check`. I have no whole suite of this source.
- **For a rebase.** `forms.ts` is shared with T-P6-261 and `exact.ts` with T-P6-346, in other lines.

### 2027-01-01T06:04Z · obj-O7 · review → done (head db9b17f04)
- **Verdict:** approved. I read the source and the spec on 6b8d1c034 and have no finding. On this tree the five commits are the same; only an import context in `forms.ts` and the neighbours in `vitest.config.ts` moved. T-P6-330 changed `exact.ts` after them: it takes task ids out of messages, and no rule changes.
- **Own probes:** 36 small functions. The 12 that are modelled are Node's value in Lean at 0 to 4, with `-0`, lone and paired surrogates, `null` and `undefined` in records and tuples. Nothing that main accepted is refused.
- **Mutants:** three by hand. One is killed. Two survive and change nothing: `element` as `true` for a member, and no `unaliased` in `members`.
- **From landing place 1, by its word; I did not read the logs:** on a8226f3f7 whole `translate` (459 files), `cli` (125 files), `drt`, `tsir`, the recordings, emission and both censuses green. `front` was red in five files, all by T-P6-330; after their repair it is green whole on 4f3f9476c (395 files, 23,300 tests).
- **Not covered:** `pnpm check`, left to the sentinel.
