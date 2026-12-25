---
id: T-P6-202
title: "The length of a list named from an `unknown` element after a nil test (`const x = xs[0]; if (Array.isArray(x)) return x.length`) is refused TSL-E500"
phase: P6
lane: front
status: done
owner: wf170-impl-T-P6-202
claimed_at: 2026-12-25T10:41Z
size: S
priority: normal
depends_on: [T-P6-198]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/test/named-unknown-list.test.ts"
  - "packages/translate/test/fixtures/named-unknown-list/**"
  - "packages/translate/test/unknown-element-after-nil-test.test.ts"
  - "packages/translate/test/fixtures/unknown-element-after-nil-test/refused.ts"
  - "fixtures/README.md"
  - "packages/front/test/fixtures/unknown-holder-panic/input.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-202 — A name of an `unknown` element that is a list

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf169-impl-T-P6-198`: the type is recorded by the front end.

## Goal
A `const` bound to an `unknown` element after a nil test, narrowed by `Array.isArray`, is read at the list of `unknown` values, as the element in place and a local declared `unknown` are.

## Why
Measured on the branch of T-P6-198:

```ts
export function named(xs: unknown[]): number { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; if (Array.isArray(x)) return x.length } return -1 } // refused TSL-E500
export function inPlace(xs: unknown[]): number { return xs[0] !== null && xs[0] !== undefined && Array.isArray(xs[0]) ? xs[0].length : -1 }                  // emitted
export function param(v: unknown): number { return v !== null && v !== undefined && Array.isArray(v) ? v.length : -1 }                                         // emitted
```

The TSIR of `named` reads `x` in `x.length` at its declared `{}` (the empty record), and that of `inPlace` reads `xs[0]` at `unknown[]`. The refusal is loud.

## Read first
- The branch of a local in the lowering of an identifier, and `unknownReadType`, in `packages/front/src/lower/expr.ts`; `namesCarrier` in `packages/translate/src/expr.ts` (T-P6-198)

## Instructions
1. Record `named` red.
2. A read of such a name that the checker types as a list of `any` or `unknown` is recorded at `unknown[]`; the translator already extracts it. Every other read is as before.
3. Move the function `listed` of `unknown-element-after-nil-test/refused.ts` to a row.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/named-unknown-list.test.ts packages/translate/test/unknown-element-after-nil-test.test.ts` → exit 0, Node against the real Lean compiler
- [x] the `--check` of the goldens, corpus and loop generators → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel (§9.2))

## Out of scope
- A list whose elements the checker types otherwise (`v is string[]`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T11:06Z · wf170-impl-T-P6-202 · in-progress → review
- Did: `packages/front/src/lower/expr.ts`: a read of a `const` whose initialiser reads an element (or a tuple member) declared `unknown`, where the checker types the name `any[]`, is recorded at `unknown[]` (`narrowedUnknownName`, the last fallback of `lowerIdentifier` before the declared type). `narrowedUnknownElement` (T-P6-173) is split into `narrowedToAnyList` and `readsUnknownElement`, which both rules use. No translator change. New test and fixture `named-unknown-list`.
- Red first: before the source change `named`, `member`, `readonlyList`, `negated`, `parenthesised`, `rebuilt` and `closure` were refused `TSL-E500`.
- Moved: `listed` of `unknown-element-after-nil-test/refused.ts` is the row `named` of the new fixture (the same function).
- Acceptance:
  - `npx vitest run packages/translate/test/named-unknown-list.test.ts packages/translate/test/unknown-element-after-nil-test.test.ts` → exit 0 (run with `tests/vitest-projects.test.ts`: 3 files passed; again in the affected run below, on the final source); 39 constants `#guard`ed in real Lean against Node
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → exit 0 each, nothing changed
  - `pnpm check` → deferred to the sentinel (§9.2)
- Affected tests, `--maxWorkers=4`: 31 files (`*unknown*`, `*is-array*`, `*predicate*`, `lower-expr*`, `untagged-presence*` of front; `*unknown*`, `typeof-*`, `constant-init*`, `claimed*`, `tested-claimed*`, `type-predicate*`, `present-index*`, `array-of-nils*` of translate; `tests/vitest-projects`) → exit 0, 519 passed. Source guards → exit 0, 259 passed.
- Gates: `pnpm typecheck:packages` → 0; `check-front-hygiene` → 0; `check-plan` → 0; `check-plan --touches-diff T-P6-202` → 0; `tsl-census --corpus generality --check` → 0; `run-check --step 12-fixture-types 13-idiom-freeze 71-census-freshness 71-tsir-determinism 72-tsir-goldens 82-lean-seam 83-builtin-ids 84-translate-imports 85-extract-callers` → 0.
- Tree: `c023518f5a57ded27ab059e8d0201357e738b839` before this entry; base `29e19b2f5`. The runs above were on base `bc8b62ea3`; the rebase brought T-P6-201 (`packages/front/src/lower/receiver-mutation.ts` and a test of `packages/translate`) and plan commits. After it: `pnpm typecheck:packages`, the three generators' `--check`, the two test files of the acceptance (7 passed), `tests/vitest-projects` and `map-size-write-back` → exit 0; the other runs were not repeated.
- Baseline-only: not measured (no full check, §9.2)
- Mutations (hand-applied, 13): 13 killed.
  - "has an emission everywhere" or the Lean test of `named-unknown-list` kills: the rule never; the initialiser's parentheses kept; the shorthand's property symbol; no tuple member; the access kind unchecked; the element in place without its list check.
  - "every other name is read at the type it was, and refused" kills: the name's list check dropped; any `const`; any element access; the element's `unknown` fact dropped; a list of any item; a `let` too.
  - `unknown-element-is-array` (front) kills: the element in place without its declaration check.
  - Two (the name's list check, a list of any item) survived the first run and got the row `symbols`.
- Probes (throwaway, 27 functions): every emitted one type-checks in real Lean; a `const x: {}` over an element already narrowed to a string or a number is refused `TSL-E512`. With `noUncheckedIndexedAccess` off, each name of an element is refused (`TSL-E246` for most), as an element name is there.
- Regenerated artifacts: unchanged
- Hub: `packages/front/src/lower/expr.ts`: clean (`git merge-tree` against `tsl/T-P6-183-never-nil-comparison`), shared 2/2
- Flakes: none. A first affected run with a pattern of 277 files was stopped by its 590 s limit at load 70, with no result; the 31 files above replace it.
- Evidence: the commits of this branch
- Deviations: 1. `vitest.config.ts`: one `SPAWNING_TESTS` entry (§8). 2. The package suites were not run (§9.2, the reviewer's).
- Open: an element of such a list bound or iterated (`x[0]`, `for (const e of x)`, `x.some(…)`) is still refused `TSL-E100`, loud; `x[0]` is refused so for a parameter declared `unknown` too. A second name (`const y = x`) and a name of a property (`v["k"]`) stay refused.
- Next: the reviewer runs the `packages/front` and `packages/translate` suites and the static steps of §9.2 rule 3.

### 2026-12-25T11:43Z · wf170-rev-T-P6-202 · review → in-progress (changes requested)
- Verdict: changes requested. The rule is right on every input tried; the whole `packages/front` suite is red because of it.
- Findings:
  - [x] **F1.** `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 1, 3 failed, 10246 passed (tree rebased onto `d55640813`). The 3 repeat when the two files run alone (load 38), and with `packages/front/src/lower/expr.ts` of `main` the same two files pass (273 passed), so they are this task's:
    - `lower-panic.test.ts`, "every contained read and certain wrap … is reached by the fixtures": `narrowedUnknownName`'s `certain(() => (shorthand === undefined ? …))` (`expr.ts:816`) is reached by no fixture of the contained-panic sweep;
    - `lower-panic.test.ts`, "the sweep's list of (target, adapter query) pairs …": `generic-constraint/package: ?` is reached and not listed;
    - `lower-panic-fixtures.test.ts`, "unknown-holder-panic: typeArguments": no longer reached there.
    - Cause: `narrowedUnknownName` asks `narrowedToAnyList` first, for every local whose type has no TSIR type, so an earlier target takes the lines of `arrayElementType`.
    - Constraint: `packages/front/test/support/lower-panic-sweep.ts` is held by T-P6-154 (plan commit `fe7a05f16`), so `SWEEP` cannot be edited here (§6 step 3(c)).
    - A fix that needs no edit of it, tried and reverted by the reviewer: (a) in `narrowedUnknownName`, remove the first line and end with `return element.kind === SyntaxKind.ElementAccessExpression && narrowedToAnyList(ctx, node) && readsUnknownElement(ctx, element)`; (b) add to `packages/front/test/fixtures/unknown-holder-panic/input.ts` (first add it to `touches` on `main`, §6 step 3(b); no active task holds it): `export const namedElementLength = (xs: readonly unknown[]): number => { if (xs[0] === null || xs[0] === undefined) return -2; const x = xs[0]; return Array.isArray(x) ? x.length : -1 }`. With both, `npx vitest run packages/front/test/lower-panic-fixtures.test.ts packages/front/test/lower-panic.test.ts packages/translate/test/named-unknown-list.test.ts` → exit 0, 276 passed.
    - Then run the two `lower-panic` files again, and the mutant "the name's list check dropped" on the new line.
- Green on the same rebased tree: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-202`, the `--check` of the goldens, corpus and loop generators, `tsl-census --corpus generality --check` → 0 each; the static steps of §9.2 rule 3 → exit 3 (their pass); steps 71-census-freshness, 71-tsir-determinism, 72, 73, 74 → 0; the two acceptance files → 0; the source guards → 0; the 8 named files (`vitest-projects` … `adapter-effect`) → 0; `heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4077 passed.
- Mutations (hand-applied, 15, on the two acceptance files and `unknown-element-is-array`): 13 killed. 2 survive and are equivalent: the rule before the mapped type (`any[]` never maps), and an item `unknown` accepted too (`unknown[]` always maps, so the rule is not asked).
- Probes (throwaway): 13 constants held Node's value in real Lean (names bound after `v is object`, `typeof … === "object"`, an annotation `object`, `readonly any[]` and `unknown[]` predicates, a nested list, a generic function, `||` and `&&`, a conditional, a template); a push, pop or write through the name, or a write of the list after it, is refused `TSL-E313`/`TSL-E314`. With `noUncheckedIndexedAccess` off, 4 of them are emitted and hold Node's value: the implementer's "each name of an element is refused" there is too broad (not a defect).
- Deviations judged: the `SPAWNING_TESTS` entry is allowed (§8). The affected run left out `lower-panic*`, which any new `certain` in `packages/front/src` affects; that is how F1 got through.
- Tracker diff: empty. Hub `packages/front/src/lower/expr.ts`: clean; T-P6-183 is merged and this branch is rebased onto it.
- Baseline-only: no (F1)
- Next: the implementer fixes F1; the next review repeats the `packages/front` suite.

### 2026-12-25T11:55Z · wf170-impl-T-P6-202 · in-progress → review (F1)
- Did: F1 fixed as the reviewer proposed. `narrowedUnknownName` (`packages/front/src/lower/expr.ts`) reads the name's initialiser first and asks `narrowedToAnyList` only for a `const` bound to an element access; the result of the rule is the same. `packages/front/test/fixtures/unknown-holder-panic/input.ts` has the function `namedElementLength`, so the contained-panic sweep reaches the rule. `SWEEP` is not edited.
- Amended on `main` first (§6 step 3(b)): `touches` +`packages/front/test/fixtures/unknown-holder-panic/input.ts` (commit `478881d03`; no active task held it).
- Tree: `1d3eef25c45f2f6a22c1ed46ddf98c8a0e306372` before this entry, rebased onto `478881d03`. Every run below is on it.
- Finding and acceptance: `npx vitest run packages/front/test/lower-panic.test.ts packages/front/test/lower-panic-fixtures.test.ts packages/translate/test/named-unknown-list.test.ts packages/translate/test/unknown-element-after-nil-test.test.ts` → exit 0, 280 passed.
- Affected tests: 60 files (`lower*`, `*unknown*`, `*is-array*`, `*predicate*`, `*panic*`, `*adapter*`, `*tsapi*`, `untagged-presence*` of front; `*unknown*`, `typeof-*`, `*claimed*`, `type-predicate*`, `present-index*`, `array-of-nils*` of translate; `tests/vitest-projects`; the source guards) → exit 0, 1524 passed.
- Gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-202`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `tsl-census --corpus generality --check` → 0 each; `run-check --step` with the ten static steps of §9.2 rule 3 and 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens → exit 3 (its pass).
- `pnpm check` → deferred to the sentinel (§9.2)
- Mutations (hand-applied on the changed line, each alone, against `named-unknown-list.test.ts`), 5 of 5 killed:
  - the name's list check dropped → "every other name is read at the type it was, and refused"
  - the element's `unknown` fact dropped → the same test
  - the access kind unchecked → all three tests
  - the list check inverted → all three tests
  - the rule never → "has an emission everywhere" and the Lean test
- Regenerated artifacts: unchanged
- Flakes: none
- Correction: the statement of the first entry that every name of an element is refused with `noUncheckedIndexedAccess` off is too broad (the reviewer emitted 4 that hold Node's value).
- Deviations: the whole `packages/front` suite was not run again (§9.2, the reviewer's).
- Baseline-only: not measured (no full check, §9.2)
- Next: the reviewer repeats the `packages/front` suite.

### 2026-12-25T12:35Z · wf170-rev-T-P6-202 · review → done
- Verdict: approved, merged under §9.2. F1 is fixed: the rule reads the name's initialiser before its narrowed type, and the whole `packages/front` suite passes.
- Tree: `537e0de195b6cda5775ec6c3ff7027036208476b` before this entry, rebased onto `0024d2913`. Main then moved by plan commits only.
- Acceptance and finding: the two acceptance files with `lower-panic`, `lower-panic-fixtures` and `unknown-element-is-array` → exit 0, 302 passed (on the base `60fafdec6`); the two acceptance files again on the final tree → exit 0.
- Pre-merge gate:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 10249 passed (record `e4139010fb10d85f`, base `60fafdec6`; not repeated after the last rebase, which brought T-P6-207, a change of `packages/translate` only);
  - the same for `packages/translate` → exit 0, 4077 passed on that base, and 4084 passed on the final tree (record `77e012cba50609c4`);
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-202`, the `--check` of the goldens, corpus and loop generators, `tsl-census --corpus generality --check` → 0 each, final tree; the ten static steps of §9.2 rule 3 → exit 3 (their pass), final tree;
  - the source guards → exit 0, final tree; the 8 named files (`vitest-projects` … `adapter-effect`) → exit 0, 312 passed, and steps 71-census-freshness, 71-tsir-determinism, 72, 73, 74 → 0 each, base `60fafdec6`.
- `pnpm check` → deferred to the sentinel (§9.2)
- Mutations (hand-applied, 9): 8 killed.
  - By `named-unknown-list.test.ts`: the list check asked of the element; the list check dropped; the `unknown` check dropped; the access kind dropped; `||` for the first check's `&&`; a symbol with no initialiser accepted; the shorthand's symbol ignored.
  - By `lower-panic` and `lower-panic-fixtures`: the list check moved back before the initialiser (F1).
  - Survivor: `namedElementLength` removed from `unknown-holder-panic/input.ts`. With the new order other fixtures reach the `certain` of the rule, so the function is not what makes the sweep pass. It is kept: the sweep then breaks each query of the rule on a name it accepts.
- Probes (throwaway): 6 constants held Node's value in real Lean (the list passed on and measured, a tuple member behind `&&`, two names in one declaration); a name bound in a `for` body is emitted and type-checks, and its constants are refused `TSL-E502` for the loop, as any are.
- Reviewer changes: none in the code or the tests.
- Deviations judged: the `SPAWNING_TESTS` entry is allowed (§8); the `packages/front` suite left to the reviewer is §9.2.
- Tracker diff: empty. R4: no regenerated artifact is listed. hub `packages/front/src/lower/expr.ts`: clean with T-P6-154 and T-P6-207.
- Flakes: none
- Baseline-only: not measured (no full check, §9.2)
