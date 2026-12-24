---
id: T-P6-112
title: "An array literal of only `undefined` and `null` passed as `unknown` emits Lean that does not build"
phase: P6
lane: translate
status: done
owner: wf147-impl-T-P6-112
claimed_at: 2026-12-24T19:33Z
size: S
priority: normal
depends_on: [T-P6-107]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/front/src/lower/expr.ts"
  - "fixtures/README.md"
  - "packages/translate/test/array-of-nils-into-unknown.test.ts"
  - "packages/translate/test/fixtures/array-of-nils-into-unknown/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-112 — An array literal of only `undefined` and `null` passed as `unknown` emits Lean that does not build

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by wf137-impl-T-P6-107.

## Goal
An array of nils that lands at an `unknown` slot is converted to the carrier element by element, or is refused.

## Why
Measured on the branch of T-P6-107, whose diff does not touch the emission:

```ts
function isList(v: unknown): boolean { return Array.isArray(v) }
export const NILS = isList([undefined, null])
```

The emission passes `TsLean.List.ofArray [(), ()]`, a `List Unit`, where Lean expects `TsLean.Unknown`: "Application type mismatch". The module does not build. Loud, never a wrong value. The same argument at an `unknown[]` slot compiles.

## Read first
- `intoUnknown` and `plan` in `packages/translate/src/convert.ts`; the type the front gives the literal; T-P0-45

## Instructions
1. Record the failure red through the real compiler, in a constant and in a function body, for `[undefined, null]`, `[null]` and `[undefined]`.
2. `null` and `undefined` must stay distinct in the carrier. If the type of the literal has lost which is which, refuse, or fix the type (then amend `touches` first, PROTOCOL §6 step 3).

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/array-of-nils-into-unknown.test.ts` → exit 0: the constants above, Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/translate` → exit 0
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- Arrays that hold any other value.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T19:46Z · wf147-impl-T-P6-112 · in-progress → review
- Did: the cause is in the front, not in `convert.ts`. The checker types `[undefined, null]` as `(undefined | null)[]` and `[]` as `never[]`; neither has a TSIR type, so `lowerArrayLiteral` took the contextual type, and at an `unknown` slot the literal itself was typed `unknown`: no conversion ran and the emission passed a `List Unit`. `literalListContext` (`packages/front/src/lower/expr.ts`) now types the literal as the list of `unknown` values it builds. Each nil then converts at its own flow site (`null` and `undefined` stay distinct) and the list at the literal's, by the existing rules of `intoUnknown`. `convert.ts` is unchanged. The empty list `[]` had the same failure and is fixed by the same rule.
- Red first: on `main`, `[undefined, null]`, `[null, undefined]` and `[]` fail in Lean ("Application type mismatch"/"Type mismatch") in a constant, an argument, a local, a result, a field, a spread and a `?:` (16 declarations of the fixture, run with `main`'s `expr.ts`). `[null]` and `[undefined]` alone already built on `main` (their type is an array type); they are kept as rows.
- Acceptance:
  - `npx vitest run packages/translate/test/array-of-nils-into-unknown.test.ts` → exit 0, 3 passed: 14 constants, and 10 functions at 4 indices each, Node against the real Lean compiler
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `npx vitest run packages/translate`: not run, the reviewer's pre-merge gate (§9.2 rule 1), box unticked; packages/front is touched too, so its suite is due as well
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Cheap gates and check-steps: `gen-tsir-goldens --check` → exit 0 (53); `gen-loop-examples --check` → exit 0; `pnpm typecheck:packages` → exit 0; `check-front-hygiene` → exit 0; steps `71-census-freshness`, `71-tsir-determinism`, `73-assumptions`, `88-census-generality-fresh` → exit 0 each; 18 affected test files of translate, front and `tests/vitest-projects.test.ts` → exit 0, 366 passed. These ran on the code commit before its rebase; after the rebase the task test and `tests/vitest-projects.test.ts` ran again → exit 0
- Tree: 8fa84df4650780ad3c73bc41b6e6c09e63f17379 (the code commit, before this handoff); base 8d81c7006
- Baseline-only: no failure seen; no full check run (§9.2)
- Probes: 6 mutants, 6 killed, all by "each one holds Node's value in the real Lean compiler": the new rule removed; its guard inverted; its element `undef`; its element `null`; in `intoUnknown`, `null` → `Unknown.undef` and `undefined` → `Unknown.null`
- Regenerated artifacts: unchanged (goldens, corpus, both censuses)
- Hub: `packages/front/src/lower/expr.ts` shared, no co-holder at the amendment; one branch added in `literalListContext`, no signature change
- Flakes: none
- Evidence: this branch
- Deviations: 1. `touches` +`packages/front/src/lower/expr.ts` (882dcf20d, on `main` before the edit). 2. `touches` +`fixtures/README.md` (8d81c7006, the provenance row, append-only §8) was amended on `main` after the row was committed on the branch, not before the edit as §6 step 3 asks; no overlap outside the append-only class. 3. The claim commit 4fa1a6d95 carries no tracker change: `main` had a V10 error from the claim of T-P6-141 at that moment, so `--write` refused; 028ca95aa repaired it, and `--check-trackers` exited 0 after 882dcf20d.
- Open: a nested list of nils (`isList([[undefined, null], [null]])`) stays a located refusal TSL-E103, since the inner literals have no context (row in `refused.ts`)
- Next: review

### 2026-12-24T21:15Z · wf147-rev-T-P6-112 · review → done
- Verdict: approved; merged under §9.2 (no full check before the merge, `pnpm check` deferred to the sentinel).
- Diff: inside `touches` on `main` (`check-plan --touches-diff T-P6-112` → exit 0); no tracker edit; hub `packages/front/src/lower/expr.ts`: clean, no co-holder, one local branch, no signature change.
- Deviations: 1 accepted (the type is lost in the front, so the fix belongs there; instruction 2 foresees it). 2 accepted (the amendment came late, but the file is append-only, §8). 3 accepted (`--check-trackers` exits 0 on `main`).
- Pre-merge gate, on the tree rebased onto 7b5948103 (front) and c58e08d8c (translate), each through `heavy.mjs --kind suite`:
  - `npx vitest run packages/front` → exit 0, 215 files, 9850 passed (record cc2c95a398bcfd06)
  - `npx vitest run packages/translate` → exit 0, 238 files, 3724 passed (record f910f9a7cf61ce61)
  - the 8 files the wave names and the task test → exit 0, 315 passed
- `main` moved during the gate. After the rebase onto c58e08d8c: 1121 tests of front, translate, tsir and `tests/` → exit 0. After T-P6-111, T-P6-137 and T-P6-140 (d3bfdb2c4): 59 files, 762 passed. After T-P6-141 (190829953): 24 files, 1213 passed. Later commits are plan commits only.
- Final tree (base 190829953): `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check` → exit 0; `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan` → exit 0; steps `71-census-freshness`, `71-tsir-determinism`, `73-assumptions`, `88-census-generality-fresh` → exit 0.
- Rebase conflicts, both sides kept: `fixtures/README.md` (row of T-P6-140) and the `SPAWNING_TESTS` list of `vitest.config.ts` (entry of T-P6-111).
- R4: no regenerated artifact is listed; none changed.
- Mutations: 7 run, 6 killed by the task test: `main`'s `expr.ts`; a refusal at the `unknown` context; a list of lists; an optional element; the empty literal left as before; a literal with a spread left as before. Survivor, equivalent: `readonly: true` on the new type. The emission never reads the flag of an array type (`grep '\.readonly\b' packages/translate/src packages/front/src/{ownership,lower}` finds only the text of a tuple in a message).
- Probes (throwaway, removed): 38 literals at `unknown` slots, branch against `main`. Now built and equal to Node: an optional parameter, an alias of `unknown`, a record field, an explicit type argument, parentheses, a tuple slot, an arrow result, `satisfies unknown`. Every located refusal is the same on both sides, and nothing that built on `main` stopped building.
- Filed: T-P6-153. `[...set, null]` emits Lean that does not build, on `main` too; it holds other values, so it is out of scope here.
- Baseline-only: yes (no failure seen in any run)
- Flakes: none. One targeted run failed to load `vitest.config.ts` because it started inside the unresolved rebase; it passed after the resolution.
