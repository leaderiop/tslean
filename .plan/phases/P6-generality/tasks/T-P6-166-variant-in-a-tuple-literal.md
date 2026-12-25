---
id: T-P6-166
title: "A variant of a tagged union in a tuple literal is refused at the union's tuple (TSL-E512)"
phase: P6
lane: translate
status: done
owner: wf156-impl-T-P6-166
claimed_at: 2026-12-25T02:12Z
size: S
priority: normal
depends_on: [T-P6-152]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/variant-in-tuple.test.ts"
  - "packages/translate/test/fixtures/variant-in-tuple/**"
  - "fixtures/README.md"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/convert.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-386                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-166 — a variant of a tagged union in a tuple literal

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf152-impl-T-P6-152`, which met it in a fixture. It is loud, never a wrong value.

## Goal
A tuple literal that holds one variant of a tagged union, alone or beside a nil, is emitted at a declared tuple of the union.

## Why
Type-valid and extracted, then refused by the translator:

```ts
export type U = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string }
export const one = (n: number): readonly [U, number] => [{ _tag: "A", a: n }, n]
export const nil = (n: number): readonly [U | undefined, number] => [n > 0 ? { _tag: "A", a: n } : undefined, n]
```

`TSL-E512`, "result at body[0].value: [UA, num] → [U, num] has no conversion". The same value as a record field or an array element is emitted (T-P6-152 has a row for each).

## Read first
- `plan` in `packages/translate/src/convert.ts`: the conversions of an array and of a record's fields

## Instructions
1. Record the failure red through the real compiler: the variant alone, with `undefined`, with `null` and with both.
2. Convert a tuple component by component, evaluating the tuple once. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/variant-in-tuple.test.ts` → exit 0, red before the fix: Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- A tuple member of type `unknown` narrowed at the read (T-P6-149).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T02:43Z · wf156-impl-T-P6-166 · in-progress → review
- Did: `convert.ts#tupleIntoTuple` lands a tuple in a tuple of the same length member by member, under one `match`, where only a member at `unknown` was converted. `namesItsType` types the matched and the built tuple where a member's term leaves its type open (a bare `none`, a lambda, a library value). Spec 008 (`TSL-E512`) and 016 (`TupleType`) stated the old refusal as a limit: rewritten, CCR-EL-386. New test and fixture, rows in `convert.test.ts`; `tuples.test.ts` pins `widenTuple` as emitted (it was refused).
- Acceptance:
  - `npx vitest run packages/translate/test/variant-in-tuple.test.ts` → exit 0, 3 passed. Red before the fix: exit 1, 2 of 3 failed (the functions were not in the emitted module)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm check`: deferred to the sentinel (§9.2)
  - the 71 files of `packages/translate/test` that mention a tuple, with `convert`, `typed-walks`, `walk-guard` and `vitest-projects` (`--maxWorkers=4`), on the rebased tree → exit 0, 74 files, 1895 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10 11 12 13 53 60 70 74 82 83 84 85 86` (full names) → exit 0; `--step 88-census-generality-fresh` → exit 0; `71-census-freshness` → ok before the rebase (no front change here)
  - `node spec/scripts/check-{registries,links,ccr}.mjs` → exit 0 each; `node scripts/check-plan.mjs --touches-diff T-P6-166` → exit 0
- Tree: `36b19bf23ca594001494acd70e0b639105f9647b` (commit `27139022458e9247600f0b444f0e5eb61de61eeb`, before this entry); base `023ef5d5fc3c4bc8022ebd4fae4bdb4d4db3a807`
- Baseline-only: yes for what ran; no full check (§9.2)
- Probes: 18 mutants of the rule, all killed (17 of them run just before the last edit, which only dropped the `unknown` and `opaque` cases of `namesItsType`), each by a named row of `convert.test.ts`: an unconvertible member kept → `refuses: a tuple with one member that has no conversion`; the `[].` step dropped → `tuple → tuple member by member`; `every` → `some` → the same row; the identity result removed → `identity: a tuple whose only other member type is a function of fewer parameters`; the one-member branch removed, or its type → `a tuple of one nil is typed`; the rule removed → 12 rows; the `_` binder → `a tuple of a nil and a variant`; a converted member kept as it is → 11 rows; the matched or the built tuple untyped → `a tuple with an option` (and the Lean probe for the built one member); always typed → `a tuple of members that name their types`; the array, map, tuple, option, fn and lib cases of `namesItsType`, one each → the row of that kind. Four more, killed on the first version of the rule, whose lines are unchanged: absent paths dropped, and the length test removed, `>=` or `<=` → `a tuple into a shorter tuple`, `a tuple into a longer tuple`. Two mutants survived on the way: one got a row, the other showed a needless case (`opaque`), removed.
- Probes of the front end (throwaway): 14 functions whose tuple member would gain an optional field (`readonly [S, number]` at `readonly [D, number]`: a parameter, a literal, a list, a `map` callback, a function value, a local, `Object.entries`) are all `TSL-E305`, so the conversion opens no hole for an excess key.
- Regenerated artifacts: unchanged; `drt-mutation --check-fresh` fresh. Typing every matched tuple would have changed `FieldPathProject.lean` and staled the DRT report, hence `namesItsType`.
- Flakes: none.
- Evidence: this branch.
- Deviations: 1. The rule covers any tuple of the same length, not only a literal with a variant: the instruction asks for a conversion component by component, and spec 016 named `[number, Circle]` into `[number, Shape]`. 2. `touches` amended on `main` (0cb013d58): spec 008, 016 and README, `tuples.test.ts`, `convert.test.ts`; CCR-EL-386 reserved there. 3. `vitest.config.ts`: one `SPAWNING_TESTS` entry.
- Open: T-P6-176 filed (a `Map` of one variant at a map of the union). The comment above the tuple case of `packages/front/src/ownership/exact.ts#missingField` still says that the translator has no tuple conversion; the code there is right and needed. Left alone, for the file is in the front package and outside `touches`.
- Next: the reviewer runs the `packages/translate` suite once.

### 2026-12-25T03:23Z · wf156-rev-T-P6-166 · review → done
- Verdict: approved, merged under §9.2 (merge first, check after).
- Diff: inside `touches` (`--touches-diff` exit 0), no tracker edit. Deviations 1 to 3 accepted: the instruction asks for a conversion component by component; the amendment is on `main` (0cb013d58); the `vitest.config.ts` hunk is one `SPAWNING_TESTS` entry.
- Acceptance, re-run: `npx vitest run packages/translate/test/variant-in-tuple.test.ts packages/translate/test/convert.test.ts` → exit 0, 124 passed; `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; mutants below.
- Mutations: 15 of my own on `tupleIntoTuple`, `namesItsType` and the length test, 13 killed. Survivor 1, the alias not unfolded in `namesItsType`: a missing row, added here (`a tuple with an alias of an option`, which kills it). Survivor 2, `depth` not incremented: equivalent for termination, since a type recursive through tuples alone is refused by the front end (`TSL-E118`, probed for an array, a map and an option) and any other cycle goes through a record, which counts.
- Probes (throwaway, real Lean compiler, exit 0): about 30 functions, among them empty lists, sets, functions of fewer parameters (literal, local, through a tuple variable, returned), nested nils, a member at `unknown`, destructuring, a conditional, `map` with `as const`; 10 of them compared with Node, all equal. 12 functions whose tuple member would gain an optional field are all `TSL-E305`.
- Pre-merge gate, on the tree rebased onto 737cfa21b: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 260 files, 3969 passed (record 4bfc8241a0fc5c7d); the 8 files the wave names → exit 0, 312 passed; `run-check --step` 10 11 12 13 53 60 70 74 82 83 84 85 86 88 → all ok (exit 3, its pass).
- `main` moved (T-P6-168, a rename in `convert.ts`, the guard line of §9.2). On the tree rebased onto 481447e2e (`6be4722f21967c1c3759f186f2f4add6da1c8113`): the same steps without 88 → all ok; `tests/*guard*.test.ts packages/*/test/*guard*.test.ts` → exit 0, 243 passed; the 77 files of `packages/translate/test` that mention a set, with `variant-in-tuple`, `convert`, `tuples`, `narrowed-to-some-variants`, `set-of-nils` and the 8 named files → exit 0, 89 files, 1808 passed. The whole suite was not repeated.
- Spec: `check-registries`, `check-links`, `check-ccr` → exit 0 each. Rebase conflicts were in append-only rows only: both kept, EL-00 renumbered to 1.392 and EL-COMP-008 to 1.114.
- Regenerated artifacts (R4): unchanged; the corpus and the DRT report are fresh.
- Baseline-only: yes for what ran; no full check (§9.2).
- Open, comments outside `touches` that still say a tuple has no conversion: `packages/front/src/ownership/exact.ts` (lines 664 and 734, held by T-P6-160) and `packages/translate/test/fixtures/annotated-pattern/input.ts` (line 52).
