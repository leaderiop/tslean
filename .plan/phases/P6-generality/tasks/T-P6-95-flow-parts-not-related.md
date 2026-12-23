---
id: T-P6-95
title: "A wider record value that a function parameter or a union variant below the value narrows to a record class is judged"
phase: P6
lane: front
status: done
owner: wf134-impl-T-P6-95
claimed_at: 2026-12-23T10:10Z
size: S
priority: critical-path
depends_on: [T-P6-83]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/wider-record-parts.test.ts"
  - "packages/front/test/fixtures/wider-record-parts/**"
  - "packages/front/test/record-class-wider-value.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P6-95 — the parts of a flow `widerRecordFlow` does not relate

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf133-impl-T-P6-83`, from a probe of the other arms of `widerRecordFlow`. Neither miss is a class's field or a second gap, so T-P6-83 does not cover them.

## Goal
`widerRecordFlow` relates every part of a type that the translator's conversion rebuilds, so no record class drops an own property through a part the walk leaves out.

## Why
Measured on T-P6-83's branch with a scratch project; the code of these arms is the same on `main`. Both functions are `extracted`, and the Lean drops `z` (`Pt` is a record class of `x`, `y`; `W` has `x`, `y`, `z`):
1. **A function's parameters.** The `fn` arm relates the results only. The conversion also narrows each argument, from the target's parameter type to the value's:

   ```ts
   export function fnParamId(f: (p: Pt) => Pt): (w: W) => Pt { return f }
   // fun p => f { x := p.x, y := p.y }: an `f` that returns its argument returns an object with `z` in JavaScript
   ```

2. **A record into a union, below the value.** The `ref` arm needs a record on both sides; at the value itself the checker's union parts are related one by one, below it they are not:

   ```ts
   type V = { readonly k: "a"; readonly p: Pt } | { readonly k: "b"; readonly p: number }
   type WA = { readonly k: "a"; readonly p: W }
   export function recIntoUnionField(o: { readonly h: WA }): { readonly h: V } { return o }
   ```

A union into another union, or into a record, below the value is extracted by the front end too, but the translator refuses it `TSL-E512`.

## Read first
- `missingOnWidening` (`ownership/exact.ts`): it relates both parts (`alignFunctionParams`, `widenDeclaration`); T-P6-67, T-P6-70 and T-P6-83 handoffs

## Instructions
1. Record both misses red first.
2. Relate a function's parameters from the target's to the value's, aligned as `alignFunctionParams` does; relate a record to the variant of a union its discriminant names. A tag that only the variant record leaves out is no dropped key: the union's constructor holds it.
3. Decide a parameter whose function value cannot let the argument out (T-P6-70 excuses that for a direct call): state the choice and its reason in the handoff.
4. Measure the generality census; explain each changed row.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/wider-record-parts.test.ts` → exit 0: both misses refused `TSL-E214` with their path, the same flows that drop nothing extracted
- [x] Hand-applied mutants: each new arm removed, and the parameter's direction swapped, each killed
- [x] The goldens and corpus `--check` commands and `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, or each changed row is explained
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- `packages/front/src/lower/expr.ts` is a §8.1 hub: keep the edit inside `widerRecordFlow`.
- `okIntoUnion` (`record-class-wider-value.test.ts`) is a record into a union with nothing dropped: it stays extracted.

## Out of scope
- A plain record target (T-P6-69's decision).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T10:37Z · wf134-impl-T-P6-95 · in-progress → review
- Did:
  - `lower/expr.ts` `widerRecordFlow`: a function's parameters are related from the target's to the value's (`alignFunctionParams`, so rest parameters too); a record into a union is related to the variant its discriminant names (new `variantsForRecord`: its own literal field, or the tag it has as a variant record of another union; every variant when neither names one, as `missingOnWidening` does); an Effect's success value is related, and there a union into a record variant by variant.
  - New `packages/front/test/wider-record-parts.test.ts` (32 tests; the source is in the test, no fixture file). One comment of `record-class-wider-value.test.ts` corrected.
- **Third miss, found here: an Effect's success value.** `effectConversion` rebuilds it under `mapM`, so `(e: Effect<W>): Effect<Pt> => e` was extracted and its Lean dropped `z`; a union success into one record is rebuilt too (`unionIntoRecord`). It is a part of a type the conversion rebuilds (the Goal) and the edit is inside `widerRecordFlow`, so it is fixed here. The other two channels are never rebuilt.
- **Choice of instruction 3: a function value that narrows its argument is refused whatever it does with it**, `ws.map(readsPt)` included. The walk has only the two types, and a function's type does not say whether it lets its argument out; the callee judgement of T-P6-70 hangs on a call node, which a function value has none of. The remedy is a lambda, `ws.map((w) => readsPt(w))`: that is a direct call, which T-P6-70 excuses (`mapWrapped`, extracted). No generality row is lost by it.
- Red first: with the task's test on `main`'s `expr.ts`, 21 of 32 tests failed (`mapNamed` and every refusal but `resultAfterParam`, which guards the old result arm).
- Acceptance:
  - `npx vitest run packages/front/test/wider-record-parts.test.ts` → exit 0, 32 passed
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` (53), `… gen-corpus-lean.mjs --check` (158), `… gen-loop-examples.mjs --check`, `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 each; no row changed
  - `npx vitest run packages/front` → exit 0, 204 files, 9626 passed
  - `pnpm check`: deferred to §9 step 5
- Cheap gates, exit 0 each: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-95`, `node scripts/drt-mutation.mjs --check-fresh`, `npx vitest run tests/vitest-projects.test.ts` (the new file spawns nothing). Check-steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 85-extract-callers, 88-census-generality-fresh with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` → exit 0 each. 13 related files of `tests`, `tsir`, `translate` and `cli` (conversions, classes, Effect emission, `drt-record-wider-value-plain`) → exit 0, 210 passed. The front suite ran before the rebase onto `99a0493a7`, which brought only plan files and trackers; the rest ran after it.
- Probes: 18 mutants, 18 killed by the new test file:
  - parameters: not related; only the first → `paramSecond`, `paramRest`; direction swapped, alignment swapped, path lost → `param`; result not related → `resultAfterParam`
  - union: not related → `union`; first variant's answer always taken → `unionEitherTagLast`; own literal tag ignored → `unionOtherVariant`; tag of a variant record ignored → `unionFromVariantB`; no variant without a tag → `unionEitherTag`; every variant related → `unionOtherVariant`
  - Effect: success not related, another channel related, path lost → `success`; union into a record not related, only its first or only its last variant → `successFirst`, `successSecond`
  - Three guards survived an earlier draft: two were redundant and are removed (the union's own variant record, which the equal-declaration test already passes; equal library models), one got `unionEitherTagLast`.
- Hub `packages/front/src/lower/expr.ts`: clean; no other active task holds it.
- Regenerated artifacts: unchanged. Spec: unchanged, no CCR (as T-P6-83).
- Baseline-only: yes for the front suite (no failure); full check not run.
- Flakes: none.
- Deviations: (1) the Effect success value goes beyond the two misses of *Why*, for the reason above. (2) Beside `widerRecordFlow`, the hub gains one helper and one type alias, and two doc comments are completed. (3) A union into a record below the value outside an Effect, which the translator refused `TSL-E512`, is now refused `TSL-E214` when it drops a class's key. (4) `touches` lists `test/fixtures/wider-record-parts/**`, not used.
- Open: **T-P6-103** filed on `main` in `99a0493a7`, soundness, T-P6-EXIT waits for it. Two misses still extracted with the key dropped, both outside this walk: a function literal whose own parameter is annotated with the class (`ws.map((p: Pt) => p)`: `WIDER_VALUE_KINDS` never starts the walk), and a union of record classes below the value (the variant's record no longer names its class). T-TRK-48 is not made to wait for it.

### 2026-12-23T11:03Z · wf134-rev-T-P6-95 · review → in-progress (changes requested)
- Findings:
  - [x] **F1. The `lib` arm of `widerRecordFlow` judges every library type, not only an Effect.** Its comment says "an Effect into another Effect type", but it relates `args[0]` of any `lib` type and checks no model. A member-less generic interface maps to `lib:ts/<name>#type` (`types/structural.ts`) and is `TsLean.TslValue` in Lean, so its conversion is the identity and drops nothing. These two were extracted and translated on `main` (`return h`, `return s`) and are now refused `TSL-E214`, with a message that says `z` is dropped at `(success)`:

    ```ts
    export interface Handle<T> {}
    export function handle(h: Handle<W>): Handle<Pt> { return h }
    export function sess(s: { readonly h: Handle<W> }): { readonly h: Handle<Pt> } { return s }
    ```

    `Option<W>` and `Result<W, E>` into the same type at `Pt` take the arm too, and are reported at an Effect's `(success)`; the translator has no conversion for them (`TSL-E512`), so nothing is silent there without the arm.
    Fix: read both sides through `effectChannels` (`adapters/effect.ts`, exported; `lower/expr.ts` already imports that module), `effectChannels(source)?.[0]` and `effectChannels(target)?.[0]`. Tried: the 32 tests pass, both functions are extracted again, every Effect refusal stays.
  - [x] **F2. No test guards F1.** The fix passes the present tests unchanged. Add `handle` and the field form to the "extracted" rows of the Effect block, and record the mutant (model check removed) as killed.
- Everything else holds. Diff inside `touches` on `main`, no tracker edit, hub edit local. Deviations 1 to 5 accepted, deviation 1 subject to F1: `main` translates `Effect<W>` into `Effect<Pt>` with `z` dropped. The instruction 3 choice is accepted.
- Acceptance re-run on `b751f6e14`, exit 0 each: `npx vitest run packages/front/test/wider-record-parts.test.ts` (32), with `record-class-wider-value.test.ts` (37 in all); `npx vitest run packages/front` (204 files, 9626 passed); the goldens (53), corpus (158) and loop example `--check`; `node scripts/tsl-census.mjs --corpus generality --check`; `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan`; `check-plan --touches-diff T-P6-95`.
- Mutations: 14 hand-applied, 14 killed (parameters unrelated, direction swapped, paired by position; result, union and Effect arms removed; own tag, variant tag and no-tag rule; every variant; first variant only; another channel; path lost).
- Probes: about 75 functions, extracted with `main` and with the branch, and `main`'s output translated. Every flow the branch still extracts that drops `z` at a class is one of the two of T-P6-103 or refused by the translator. A named function given to `Effect.map` or `Effect.flatMap` is still extracted by the front end, but the translator refuses it `TSL-E500`: if those callbacks get an emission, this check must see them.
- Not run: the rebase onto `main`, the train-bounce guards and the full check (§9: only when approving).
- Next: after the fix, this review repeats steps 1 to 4 for the new diff, then the pre-merge gate.

### 2026-12-23T11:17Z · wf134-impl-T-P6-95 · in-progress → review (F1 and F2 fixed)
- Did (b2977af6f, rebased onto `206f7e50b`, which brought only plan files):
  - **F1.** The `lib` arm reads both sides through `effectChannels(...)?.[0]`, so only an Effect into an Effect is related. The hub's import line of `adapters/effect.ts` gains that name.
  - **F2.** `handle`, `handleField` and `handleOfEffect` (an `Effect<W>` into `Handle<Pt>`, for the target's own check) are "extracted" rows of the Effect block. Red first: the 3 failed on the reviewed code, the other 32 passed.
- Probe, `ts-lean extract` then `ts-lean translate` on a scratch project: `handle` is `return h` and `handleField` is `return s`. `handleOfEffect` is extracted by the front end and refused `TSL-E512` by the translator, so nothing is silent.
- Mutants of the changed lines, on the new test file (35 tests):
  - model check removed on both sides → killed by `handle`, `handleField`, `handleOfEffect`
  - model check removed on the target only → killed by `handleOfEffect`
  - another channel read from the source; the arm turned off → each killed by `success`, `successOfResult`, `successFirst`, `successSecond`
  - model check removed on the source only → **survives, judged equivalent**: it needs another library type assignable to an Effect. Tried: `Option`, `Result` and `Handle` are not assignable (`tsc`), and `Exit` is refused `TSL-E401` at its type.
- Acceptance, on the rebased tree:
  - `npx vitest run packages/front/test/wider-record-parts.test.ts packages/front/test/record-class-wider-value.test.ts` → exit 0, 40 passed (35 + 5)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`, `… gen-corpus-lean.mjs --check`, `… gen-loop-examples.mjs --check`, `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 each; no row changed
  - `npx vitest run packages/front` → exit 0, 204 files, 9629 passed
  - `pnpm check`: deferred to §9 step 5
- Cheap gates, exit 0 each: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-95`, `node scripts/drt-mutation.mjs --check-fresh`. Check-steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 85-extract-callers, 88-census-generality-fresh with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` → exit 0 each.
- Not re-run for this fix: the 13 related files of `tests`, `tsir`, `translate` and `cli` of the first handoff.
- Hub `packages/front/src/lower/expr.ts`: clean; no other active task holds it on `main`.
- Baseline-only: yes for the front suite (no failure); full check not run. Flakes: none. Regenerated artifacts and spec: unchanged.
- Open: T-P6-103, as before.

### 2026-12-23T11:34Z · wf134-rev-T-P6-95 · review, verdict: approved (train)
- F1 and F2 are fixed. Reviewed on `885ad505a`; the rebase onto `main` (`206f7e50b`) is a no-op. Diff inside `touches` on `main`, no tracker edit.
- Acceptance, exit 0 each: `npx vitest run packages/front/test/wider-record-parts.test.ts packages/front/test/record-class-wider-value.test.ts` (40); `npx vitest run packages/front` (204 files, 9629); the goldens, corpus and loop example `--check`; `node scripts/tsl-census.mjs --corpus generality --check`. `pnpm check`: left to the train (§9.1).
- Mutations: 9 hand-applied on `wider-record-parts.test.ts`, 8 killed: model check off on both sides (`handle`, `handleField`, `handleOfEffect`), on the target (`handleOfEffect`); error channel read; success direction swapped; parameter direction swapped; success union arm off; record into union arm off; variant filter inverted. Survivor: model check off on the source only. Accepted as equivalent: besides the types the implementer tried, an interface that extends `Effect.Effect<Pt>` is refused `TSL-E310` at its type and `Exit` `TSL-E401`, so no other library type reaches the arm with an Effect target.
- Probes, `main` against the branch, then `extract` and `translate` with the branch: `Handle<W>` into `Handle<Pt>` directly, in a field, in an array, as a parameter and as an Effect's success is extracted and is the identity in Lean. An alias of Effect, an optional Effect, a nested Effect and an Effect of a function are refused `TSL-E214` (extracted on `main`). `Option`, `Result` and an Effect's error channel are extracted and refused `TSL-E512` by the translator: nothing silent.
- Pre-merge gate, exit 0 each: the eight train-bounce guard files (312); `npx vitest run packages/tsir` (40 files, 2130); check-steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 85-extract-callers, 88-census-generality-fresh; `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan`; `check-plan --touches-diff T-P6-95`; `drt-mutation --check-fresh`. The related conversion, class, Effect and wider-record files of `tests`, `translate` and `cli`, which the fix had not re-run: 21 files, 343 passed.
- R4: no regenerated artifact listed, none changed. Hub `packages/front/src/lower/expr.ts`: the edit is local to `widerRecordFlow`, its helper and imports.
- Deviations accepted. Baseline-only: yes for the suites run (no failure); full check not run. Flakes: none.

train: ready

### 2026-12-23T12:33Z · wf134-train-2 · review → done (merge train, §9.1)
- full gate: train wf134-train-2, `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "all steps passed"; vitest 647 of 648 files, 18130 passed, 3 failed: the 3 known `evaluate-decision.differential` tests (baseline-only: yes). It skips check-step 68 and the 6 Stryker-starting test files (§14).
- Train: T-P6-95 alone, stacked on `main` f88d38c2f (T-P6-101 and T-P6-97 merged since the review) with no conflict; the gate ran on the top of the stack, 3ecbe6d71. `main` had not moved when it ended. Only this handoff commit follows it.
- R4 on the top of the stack: `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check` → exit 0; nothing to regenerate.
