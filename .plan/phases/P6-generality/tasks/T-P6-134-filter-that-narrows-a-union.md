---
id: T-P6-134
title: "`xs.filter` with a callback that narrows a union (`filter((u) => typeof u === \"string\")`) emits ill-typed Lean"
phase: P6
lane: translate
status: done
owner: wf148-impl-T-P6-134
claimed_at: 2026-12-24T23:47Z
size: M
priority: normal
depends_on: [T-P6-108]
human_gate: null
touches:
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/narrowing-filters.test.ts"
  - "packages/translate/test/fixtures/narrowing-filters/**"
  - "fixtures/README.md"
  - "packages/translate/test/facade.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/recursive.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-134 — a filter that narrows its elements

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf142-impl-T-P6-108`, which met it in a probe. The unions of T-P6-108 are not needed to reproduce it.

## Goal
A `filter` whose result element type is narrower than the receiver's gives the list of the narrowed elements.

## Why
Extracted with no diagnostic, emitted with no refusal and rejected by Lean ("Type mismatch: `filterM` has type `List Sum_StringOrNumber` but is expected to have type `List JsString`"):

```ts
export function texts(us: readonly (string | number)[]): string[] { return us.filter((u) => typeof u === "string") }
export type S = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly s: string }
export function as(us: readonly S[]): number[] { return us.filter((u) => u.k === "a").map((u) => u.n) }
```

The checker infers a type predicate for the callback (or reads the written `u is T`), so the call's type is the narrowed array; `TsLean.Array.filterM` keeps the element type. The failure is loud, never a wrong value.

## Read first
- the `Array.filter` row of `packages/translate/src/facade.ts`, `typeofNarrowing` of `typeof-unions.ts`, `variantNarrowing` of `expr.ts`, T-P6-104

## Instructions
1. Record the failures red through the real compiler: a union of primitives, one with a `Date`, an array or a record member, a discriminated union, and an option (`u !== undefined`), each with an inferred and a written predicate.
2. Take each kept element through the narrowing a read of it uses, a wrong one a model failure; refuse what has no narrowing.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/narrowing-filters.test.ts` → exit 0: Node-vs-Lean rows for each case of instruction 1
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/translate` → exit 0
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- `find` and `findLast`, unless the measurement shows the same defect.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T00:29Z · wf148-impl-T-P6-134 · in-progress → review
- Did:
  - `packages/translate/src/expr.ts`: `predicateNarrowing` replaces `predicatePayload`/`presentPayloads`. The row still runs the callback once per element and keeps the receiver's elements; `elementNarrowing` then takes each kept element to the narrowed type: nils removed (one or both of `T | null | undefined`), narrowed to a nil, a kind of a union of primitive members (`typeofNarrowing`), a variant (`variantNarrowing`), a payload inside an option that stays, and the declared union of some variants (`variantsNarrowing`, new). An element a false predicate kept is a model failure. Any other narrowing is `TSL-E500`.
  - `find` had the same defect (measured: `firstText`, `firstTextAt`, `firstTextOf`, `firstA`, `firstDate`, `firstOr`, `firstPresentText`, `liedFind` rejected by Lean), so `Array.find` and `Array.find:idx` declare `predicateNarrows` in `facade.ts` too. `findLast` is an external typed at the call's own result and does not have it.
  - On an optional chain, `o?.xs.find((u): u is undefined => …)` checks the found value as well.
- Acceptance, on the tree rebased onto b6324eced:
  - `npx vitest run packages/translate/test/narrowing-filters.test.ts` → exit 0, 3 passed. Every fixture function has rows, run in Node and `#guard`ed in the real Lean compiler, each case of instruction 1 inferred and written; false predicates; two controls; six refusals.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical.
  - Mutants: below.
  - `npx vitest run packages/translate`: NOT run, the reviewer's pre-merge gate (§9.2).
  - `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Red first: on `main`'s translator, Lean rejected about 40 functions of the first draft of the fixture ("Type mismatch", "Application type mismatch").
- Affected tests: 38 files, 641 passed, exit 0 (`filter`/`find`/chain/`mutation-expr-*`/`facade`/`conversion-point-guard`/unions, `tests/translate-form-guard`, `tests/vitest-projects`). The first run of this set, on an earlier commit, had 6 failures: one real regression of mine, fixed (a PURE row on a chain, `o?.m.get(k)`, lost its `Option.join`), two rows of `mutation-expr-s06` that pinned the ill-typed list, the missing `SPAWNING_TESTS` entry.
- Cheap gates, exit 0: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-134` (12 paths), `gen-loop-examples.mjs --check`, `drt-mutation.mjs --check-fresh`. Check-steps (exit 3, the partial pass): 10, 11, 12, 13, 60, 70, 74, 82, 83, 84, 85, 86, 89.
- Tree: 594a1b8749fee52321cb1c752ae82021288da4d8 before this entry; base 087663149 (T-P6-148, `packages/front`, and plan commits landed since the runs above; run again on this base, each exit 0: ten of the test files with `narrowing-filters` first, `typecheck:packages`, `gen-corpus-lean.mjs --check`).
- Baseline-only: no full check run.
- Probes: 34 hand-applied mutants, 34 killed, run against `narrowing-filters`, `mutation-expr-s04`, `-s10`, `nested-option`, `facade`, before the rebase onto T-P6-158. "rows" is the first test of `narrowing-filters`, "refused" its third:
  - `predicateNarrows` removed from `find`, `find:idx`, `filter:idx` → rows, `facade`; its guard removed → `facade`, rows.
  - `found` ignored → rows; a discarded `filter` not left alone → `mutation-expr-s10`; equal elements not left alone → `mutation-expr-s04`; same-Lean-type test removed → `mutation-expr-s04`.
  - Nil: a present value accepted (`liedAbsent`), `Nilable` pattern dropped, option kept whatever its nil, two nils swapped, `Nilable.val` replaced by `some`, `val?` by `notNull?`, `notUndef?`/`notNull?` swapped, the step after the unwrap dropped, its nil not updated → rows, each.
  - Kinds: the member step removed → rows. Variants: `asRecord` ignored (`ownRecord`), the plain form removed (text assertion) → rows; the intersection refusal removed → refused.
  - Some variants: step removed → rows; `every(own)` removed, → `some`, tag test removed (`otherRecord`), shape test removed → refused; the wildcard arm never, always (`again`) → rows.
  - The final refusal removed → refused. Chain: a found nil unchecked, its value bound to `_`, the join removed, the narrowing not passed → rows. `getDM` failing with a throw → `mutation-expr-s04`, rows.
  - The pure-row join on a chain: its removal is the regression above → `map-get-interpreted`, `optional-chain-calls`.
- Not killed by a test: `if (payload === undefined) return undefined` (option to option) is unreachable, two options of one nil whose payloads are one Lean type are one Lean type; it is there for the type checker.
- Regenerated artifacts: unchanged.
- Hubs: hub `packages/translate/src/facade.ts`: clean; hub `packages/translate/src/expr.ts`: clean (T-P6-158 landed below, rebased with a conflict in `fixtures/README.md` only, both rows kept; no co-holder now).
- Flakes: none.
- Evidence: this branch.
- Deviations:
  1. The assignment names reviewer findings and an existing worktree; the task was `todo` with neither, so it was a new claim (1c7d1ebd5).
  2. The claim added `expr.ts` and `fixtures/README.md`; two amendments added `facade.test.ts`, `conversion-point-guard.test.ts` (its list of type queries `expr.ts` may import gains `leanKey`, as `effect.ts` has) and `mutation-expr-s06.test.ts`.
  3. A narrowing the model does not have is now refused also where only the length was read (`.filter((u): u is A & Extra => …).length` elaborated before): instruction 2.
  4. Beyond the narrowings a read uses: the declared union of some variants. Refusing it would have lost `us.filter((u) => u.k !== "b").length`, which translated before.
- Open: T-P6-164 (filed): a LOCAL narrowed to some variants emits ill-typed Lean, and the union of some variants has no conversion to the whole (`TSL-E512`), so `filter((u) => u.k !== "b")` returned as `Shape[]` stays refused when the rest is declared. A variant whose record holds the union itself has no canonical shape and is refused there (`recursive`).
- Next: the reviewer's gate: `packages/translate` whole, steps 74 and 89, the static steps.

### 2026-12-25T01:31Z · wf148-rev-T-P6-134 · review → done
- Verdict: approved, merged under §9.2.
- Did, as reviewer (test files only; no source change):
  - `packages/translate/test/mutation-expr-s06.test.ts`: a row "an option behind an alias narrows as the option it is, on each side". My mutants "`held` not resolved" and "`kept` not resolved" in `elementNarrowing` survived the implementer's tests; the row kills both. The front end inlines such an alias (three fixture rows I tried did not reach it), so the row is synthetic TSIR.
  - `packages/translate/test/recursive.test.ts` (touches amended on `main`, 8a6c2aad9): its synthetic `filter` over `Node[]` was typed `string[]`, a narrowing no checker gives, now refused with TSL-E500. It is typed at the receiver's elements. The implementer had not run this file; the whole suite found it.
- Acceptance:
  - `npx vitest run packages/translate/test/narrowing-filters.test.ts` → exit 0, 3 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → first run exit 1 (3807 passed, the `recursive.test.ts` row above, which also failed alone); after the fix exit 0, 252 files, 3808 passed, record dea09eee40f5e638
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Gate, exit 0: the eight extra files of the assignment (312 passed); `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `--touches-diff` (13 paths), `gen-tsir-goldens.mjs --check`, `gen-loop-examples.mjs --check`, `drt-mutation.mjs --check-fresh`; check-steps 10, 11, 12, 13, 60, 70, 71-census-freshness, 74, 77, 79, 82, 83, 84, 85, 86, 88, 89.
- `main` moved during the suite (T-P6-162, `packages/front/src/types/collect.ts`, and plan commits). Run again on the final base, exit 0: the generators, typecheck, hygiene, the static steps and 74, and 11 test files (245 passed).
- Tree: f8cc80b2cc7528cb3d653f69ae54ec409ce54f4d before this entry; base 3ff1565f4.
- Baseline-only: no full check run (§9.2).
- Probes: 16 mutants of my own; 13 killed by the implementer's tests, 2 by the new row, 1 equivalent (`key !== undefined` dropped: `leanKey` is undefined only on an internal error of the type mapper). A throwaway file of 26 functions (tuple receiver, `Map` payloads, nested and conditional filters, a default parameter, a callback that throws, a derived interface, `null` elements): every one emitted is accepted by Lean, the rest are refused with a code.
- Regenerated artifacts: unchanged.
- Hubs: hub `packages/translate/src/facade.ts`: clean; hub `packages/translate/src/expr.ts`: clean with T-P6-161 (claimed during this review).
- Flakes: none.
- Deviations: 1 to 4 accepted. `find` is within "Out of scope … unless the measurement shows the same defect"; it was measured.
- Open: T-P6-161 (`find` that narrows a union, claimed by `wf153-impl-T-P6-161`) overlaps: its emitted-Lean part is delivered here (`predicateNarrows` on both `find` rows). What stays there is its own rows and `packages/translate/src/model-run.ts`; it rebases onto this merge.
- Next: T-P6-161 reuses `predicateNarrowing` and `elementNarrowing`.
