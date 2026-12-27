---
id: T-P6-344
title: "A list built by a callback of the library is known by its type alone: `bs.map((b) => ({ a: 0, ...(b !== undefined ? { b } : {}) }))` is refused at records with no tag"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-27T03:30:04+01:00
size: S
priority: normal
depends_on: [T-P6-297]
human_gate: null
touches:
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/es/collections.ts"
  - "packages/tsir/src/builtins/index.ts"
  - "packages/tsir/test/builtins-catalogue.test.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
  - "tests/translate-front-free-guard.test.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/tsir/src/builtins/es/array.ts"
  - "packages/front/test/callback-built-list.test.ts"
  - "packages/front/test/fixtures/callback-built-list/**"
  - "packages/translate/test/callback-built-list.test.ts"
  - "packages/translate/test/fixtures/callback-built-list/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - "packages/translate/test/support/runs-as-node.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-433
---

# T-P6-344 — a list built by a callback

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf192-impl-T-P6-297. T-P6-297 lost this form; nothing in it is unsound.

## Goal
What a library call builds from what the program writes in its arguments is known as if the program had written it in place.

## Why
```ts
type U = { readonly a: number } | { readonly b: string }
export function each(bs: readonly (string | undefined)[]): readonly U[] {
  return bs.map((b) => ({ a: 0, ...(b !== undefined ? { b } : {}) }))
}
export function entries(b: string | undefined): ReadonlyMap<string, U> {
  return new Map([["x", { a: 0, ...(b !== undefined ? { b } : {}) }]])
}
```
Both are refused `TSL-E305` (at `[].b` and `(value).b`) and were extracted before T-P6-297. The key `b` holds a value whenever it is there, but the walk of `nonRecordFlow` knows the result of a call by its type. `(b): U => …` and `bs.map<U>(…)` are admitted. No fact of the built-in catalogue says that the elements of the result are what the callback returns, or the elements of an argument.

## Read first
- `packages/front/src/ownership/exact.ts`: `Origin`, `originsOf`, `elementOrigins`, `resultOrigins` (T-P6-297)
- `packages/tsir/src/builtins/es/` and the `result` relation of `packages/front/src/value-sources.ts`

## Instructions
1. Red first: the two functions above, `flatMap`, `filter`, `Array.from` with a callback, and `new Map` with entries; beside each one the same call whose callback or argument may give a nil, which stays refused.
2. Give the catalogue a fact for where the elements of a result come from, and let `elementOrigins` read it. No list of names in the analysis.
3. A result that a later call changes in place (`fill`, `push`) is not what the callback returned.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/callback-built-list.test.ts packages/translate/test/callback-built-list.test.ts` → exit 0, red before the fix
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A build kept in a local first.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T14:15Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: `runs-as-node.ts`: the test gives the opaque externals of its program a definition, so that a call the model does not have runs too.

### 2026-12-27T14:38Z · obj-O5 · claimed → review
Slice 3 of O5: T-P6-344 and T-P6-299, one branch, `tsl/O5-built-by-calls`, on the tip of T-P6-352 (`tsl/O1-tag-of-a-variant`, fcc25970b), so it merges after O5's first branch and T-P6-352.
- Did:
  - T-P6-344: the catalogue says where the elements of what a call allocates come from (`BuiltinFacts.elements`, `ElementSource`): the elements of the receiver or an argument, what the callback returns for them, an argument itself, opened one level where the member does. `elementOrigins` of `ownership/exact.ts` reads it; no name is in the analysis. The entries of a map are related through the same function. What `Object.freeze`, `Object.seal` and `Object.preventExtensions` give back shows what their operand shows.
  - T-P6-299: `returnedLocal` (`value-sources.ts`) is the one answer to "which local does this return move out": `x`, a cast of it, the three calls around it, nested too. The lowering (`receiver-mutation.ts`), the escape analysis and the facts of fresh and writable results (`ownership/local.ts`) read it. The result is writable only where the restriction leaves the slot alone (`Map`, `Set`, `Date`).
  - Test support: `runsAsNode` takes a definition for each opaque external, so functions that call `flatMap`, `Array.from` or `Object.freeze` run in Lean too. An external with no definition, or a definition with no external, is an error.
- Acceptance:
  - `vitest run packages/{front,translate}/test/{callback-built-list,restricted-on-return}.test.ts packages/front/test/sealed-builders.test.ts` → exit 0, in the run below. 28 functions of T-P6-344 and 15 of T-P6-299 agree with Node in real Lean, and one wrong answer is rejected in each. Red before: on `main` the two programs of *Why* are refused `TSL-E305` and `TSL-E313`.
  - 215 test files that name the changed modules, the two codes or the catalogue, with the guards: 11167 passed, 2 failed (`vitest-projects`, `receiver-mutation`). Both are red without this slice, on the branches below it, and are repaired there: 1f2a5fe9f of `tsl/O5-one-type-of-a-union`, and one line of T-P6-352. No whole suite was run.
  - `record-tsir --check` (419), `gen-tsir-goldens --check` (53), `gen-corpus-lean --check` (158), tsc of `packages`, front hygiene, spec checks → exit 0.
- Tree: 94ad6a17d898b85cd12bca183d1bf435f06530f4 (869e60c57); base fcc25970b
- Baseline-only: no
- Outputs: `compare-outputs: 15 of 631 programs changed (outcome 0, TSIR 15, Lean 0); 2 new, 0 gone`. One class: `return x as T` moves `x` out as `return x` does, so the local is in `borrowedLocals` and no longer in `escapingLocals`. No outcome and no Lean text changes.
- Probes: 40 mutants, of which two live in the code as it is now. e17 reads `receiver ?? args[0]`: equivalent, since a call with `elementsOf: 0` has no receiver. v7 lets `returnedLocal` name something that is no local: a later test refuses the module constant (`constant`), so it is held twice. Three facts that no program could show (the key of a map, the type of an entry, `rest` of an argument) are removed instead of tested.
- Regenerated artifacts: the recordings of the 15 programs; `catalogue.golden.json`: every entry has the new key `elements`, 51 are not empty, and nothing else differs (compared by a script).
- Flakes: none
- Evidence: commit 869e60c57.
- Deviations: 1. `runs-as-node.ts`, `local.ts` and `value-sources.ts` were added to the touches. 2. Eight workers.
- Open: 1. `catalogue.ts` is in the harness closure of the DRT mutation keys, a shared input. By D-35 (K4, K5) the results stay and the report names them as older; step 86 fails only for a mutant whose own edit or modules changed, and this branch changes none (no golden, no corpus file). The complete run follows once T-P6-262, T-P6-322 and this slice are on `main` (decision of the coordinator). 2. Refused still, as on `main`: a record whose field was written before it is frozen on return (`o.x = n; return Object.freeze(o)`), `c ? Object.freeze(out) : out`, a builder returned frozen inside `try … catch`, and a build by a named function with no result type.
- Next: nothing of these two tasks is left. T-P6-322 changes `catalogue.ts` and its golden too: the later one regenerates the golden.

### 2026-12-27T21:00Z · obj-O5-rev-3 · slice 3 of O5 (T-P6-344, T-P6-299): approved, review → done
- **Judged** at 7bcc29db7 against fcc25970b, in a worktree of my own. 42 and 38 programs about lists that a callback builds and about builders that are frozen or sealed as they are returned: no wrong value. 8 functions that are accepted now agree with Node in real Lean.
- `compare-outputs`: 15 of 631 programs, TSIR only, one cause (`return x as T` moves `x` out, so it goes from `escapingLocals` to `borrowedLocals`).
- Mutants: 15 of mine, 13 killed; e17 and v7 are equivalent, as the handoff says. 130 tests green.
- **Loss found, repaired in T-P6-406**: `Object.freeze({ us: texts.map(…), one: { a: n } })` is refused `TSL-E305`.
- The entry stands for T-P6-299 too.
- **Gate of the train** (T-P6-344, T-P6-299, T-P6-302, T-P6-262, T-P6-322 in one branch, `node scripts/gate.mjs`) on 83e52ed82: 29 checks green, tree 91362bf10. Suites: front 12421, translate 5022, tsir 2394, cli 1095, drt 759, smt 365 passed. Not run here: the full `pnpm check`, which the sentinel makes after the merge.
