---
id: T-P6-166
title: "A variant of a tagged union in a tuple literal is refused at the union's tuple (TSL-E512)"
phase: P6
lane: translate
status: review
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
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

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
