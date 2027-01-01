---
id: T-P6-261
title: "A callback that declares no parameter (`ns.map(() => 1)`) makes the call an opaque external"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-31T23:07Z
size: M
priority: normal
depends_on: [T-P6-361]
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/front/src/lower/expr/lib-call.ts"
  - "packages/front/src/lower/expr/lambda.ts"
  - "packages/translate/src/facade.ts"
  - "packages/front/test/callback-without-parameters.test.ts"
  - "packages/front/test/fixtures/callback-without-parameters/**"
  - "packages/translate/test/callback-without-parameters.test.ts"
  - "packages/translate/test/fixtures/callback-without-parameters/**"
  - "fixtures/README.md"
  - "fixtures/provenance/**"
  - "packages/translate/src/model-run/library/arrays.ts"
  - "packages/translate/test/mutation-model-run-library.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/tsir/test/mutation-forms.test.ts"
  - "packages/tsir/test/builtins-forms.test.ts"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/changes/CCR-EL-804.md"
  - "vitest.config.ts"
  - "packages/translate/test/facade.test.ts"
  - "packages/translate/test/array-sort.test.ts"
  - "packages/translate/test/array-to-sorted.test.ts"
  - "packages/translate/test/empty-list-below-an-operator.test.ts"
  - "packages/translate/test/callback-signatures.test.ts"
  - "packages/translate/test/rest-params.test.ts"
  - "packages/translate/test/fixtures/array-sort/shapes.ts"
  - "packages/translate/test/fixtures/array-to-sorted/shapes.ts"
  - "packages/translate/test/fixtures/callback-signatures/input.ts"
  - "packages/translate/test/fixtures/rest-params-library/input.ts"
  - "packages/translate/test/fixtures/external-lossy-arguments/input.ts"
  - "packages/front/test/fixtures/external-lossy-arguments/input.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/block-lambda.test.ts"
  - "packages/front/test/loud-emission-failures.test.ts"
  - "packages/front/test/fixtures/loud-emission-failures/input.ts"
  - "packages/translate/test/loud-emission-failures.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-804                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-261 — callback without parameters

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf177-impl-T-P6-221, from its probes. No wrong value is known; the call says nothing of its result.

## Goal
`ns.map(() => 1)` is the call `ns.map((_) => 1)` is.

## Why
```ts
export function ones(ns: readonly number[]): readonly number[] { return ns.map(() => 1) }              // extCall `x:es/ReadonlyArray#prototype.map`
export function held(x: unknown, ns: readonly number[]) { return ns.map(() => ({ v: x })) }           // TSL-E101, an argument of that external
```
`elementCallbackForm` (`forms.ts`) accepts a callback whose `fn` type has the parameters the form passes, one or two. JavaScript drops an argument that a function does not declare (ECMA-262 §10.2.11), so a function with fewer parameters is one that ignores the others. The second example is the third one of T-P6-221, whose element type is right since then.

## Read first
- `packages/tsir/src/builtins/forms.ts`: `elementCallbackForm`, `reduceForm`, `CallForm.callback`
- `packages/front/src/lower/expr.ts`: `lowerLambda`, `callShapeFacts`

## Instructions
1. Red first: `map`, `filter`, `some`, `every`, `find`, `reduce` with no parameter and with fewer than the form passes, an arrow, a function expression and a named function.
2. Give the function the parameters it ignores in one place, for every form with a callback. A named function is wrapped, never changed.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/callback-without-parameters.test.ts packages/translate/test/callback-without-parameters.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A callback that observes the list itself (the third argument).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` −= T-P6-221, which now waits for T-P13-03. The first example and the rule do not need it. The second example (`held`, over an `unknown` value) is a row of T-P13-03; here it only has to stop being an argument of an external.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/lib-call.ts`, `expr/lambda.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2027-01-01T02:24Z · obj-O1 · handoff
- **Rule.** A callback of a list method, a `sort` comparator or `reduce` that declares fewer parameters than the method passes is the callback with the others ignored. One place decides it (`callback.all` and `arityRejection` in `forms.ts`), one place writes it (`droppingArguments` in `facade.ts`): a literal gets `_` parameters, any other function value is wrapped and evaluated once. CCR-EL-804, spec 014.
- **Limits, all stay externals, as before.** `findIndex`, `findLast`, `findLastIndex`, `flatMap`, `reduceRight`, `Array.from(xs, f)`, `Object.groupBy`, `Map.groupBy`, `reduce` without a start and `replace(text, f)` have no form at the full number of parameters either. So do a callback with the third parameter, the list, and one whose index parameter is optional or has a default.
- **Against Node in Lean,** on this base: three random families, 9741 cases, 7013 returned on both sides, 18 threw on both, 0 different. The rest stops in the model (an integer that is not safe, an external).
- **Mutants by hand:** 23, all killed.
- **Recordings.** Nine changed: in eight a call that was an external is modelled, in `8fefcaf1` only a name in messages. Three of them are made again on T-P6-537.
- **Checks on 6eb641a82:** the changed tests and their neighbours, 15 files and 596 tests; `static-steps` and `source-readers` of the gate; goldens and corpus `--check`.
- **Left to the landing place** (the rule of 2027-01-01): `packages/front`, `packages/translate` and `packages/tsir` whole, then `packages/cli`, `packages/drt` and `pnpm check`. I have no whole suite of this source, and have taken mine out of the queue.
- **Base.** The branch stands on T-P6-537 (0f4803489), which is not on main yet.
- **For a rebase.** T-P6-355 changes `packages/front/test/fixtures/external-lossy-arguments/input.ts` too. Whoever lands second runs the two `external-lossy-arguments` tests and `node scripts/record-tsir.mjs`.

### 2027-01-01T04:58Z · obj-O7 (ae1bee9ebdd48c5d7) · review → done
- **Source.** Approved at 43bcd715e. The source patch on the joined tree 58a7861ff is the same by `git patch-id`, and so are the seven commits with tests and recordings, up to the older rows of f097c5095.
- **Against Node, by me:** 68 functions of my own with callbacks of fewer parameters; no value differs. 440 related tests green, and three sampled mutants killed.
- **Found in the review and repaired by the author:** one stale recording.
- **Gate of landing place 1 on 58a7861ff,** all 32 checks green: front 23148 tests in 393 files (4 files reused), translate 5856 in 458, cli 3054 in 124, drt 1114 and 1 skipped in 51, tsir 2711 in 62; `recorded-tsir` and `emission` green.
- **Not read by me:** the two recordings that the landing place made again for the joined tree; `recorded-tsir` holds them to the front end.
- `pnpm check` is run by the sentinel after the merge (PROTOCOL §9.2).
