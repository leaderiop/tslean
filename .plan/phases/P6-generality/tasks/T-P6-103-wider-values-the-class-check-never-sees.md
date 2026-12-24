---
id: T-P6-103
title: "A wider record value narrowed to a record class by a function literal's own parameter type, or by a union of classes below the value, is judged"
phase: P6
lane: front
status: review
owner: wf137-impl-T-P6-103
claimed_at: 2026-12-23T17:27Z
size: S
priority: critical-path
depends_on: [T-P6-95]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/fixtures/panic-survivors/input.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/context.ts"
  - "packages/front/test/wider-record-literals.test.ts"
  - "packages/front/test/fixtures/wider-record-literals/**"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P6-103 — wider values the class check never sees

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf134-impl-T-P6-95`. T-P6-95 completed the walk over two types (`widerRecordFlow`). These two misses are outside it: in one the walk is never started, in the other the types it reads no longer name the class.

## Goal
No record class drops an own property at a function literal whose parameter is annotated with the class, nor at a union of record classes below a value.

## Why
Measured on T-P6-95's branch and on `main` `1271a55a7` with a scratch project. Every function is `extracted` and translated, and the Lean drops `z` (`Pt` is a record class of `x`, `y`; `W` has `x`, `y`, `z`):

1. **A function literal.** `WIDER_VALUE_KINDS` has no `ArrowFunction` or `FunctionExpression`, on the ground that a literal's parts are judged where they are lowered. Its result is; its annotated parameter is not:

   ```ts
   export function mapArrow(ws: readonly W[]): readonly Pt[] { return ws.map((p: Pt) => p) }
   // mapM (fun p_7 => (fun (p : Pt) => pure p) { x := p_7.x, y := p_7.y }): in JavaScript each element keeps `z`
   export function arrowRet(): (w: W) => Pt { return (p: Pt) => p }
   ```

2. **A union of record classes below the value.** `variantRecordIdentity` gives each variant a record of its own, which `recordClassOf` does not know. At the value itself the checker's union parts are related one by one, so the class is seen and the flow is refused; below it the walk meets only the variant's record:

   ```ts
   class TA { readonly k: "a" = "a"; readonly x: number = 0 }
   class TB { readonly k: "b" = "b"; readonly y: number = 0 }
   interface WTA { readonly k: "a"; readonly x: number; readonly z: number }
   export function clsUnion(o: { readonly h: WTA }): { readonly h: TA | TB } { return o } // { h := U.a { x := x.h.x } }
   ```

## Read first
- `widerRecordClassValue`, `WIDER_VALUE_KINDS`, `widerRecordFlow` and `variantsForRecord` (`lower/expr.ts`); T-P6-70 and T-P6-95 handoffs
- the union arm of `types/map-type.ts` and `recordClassOf` (`types/context.ts`)

## Instructions
1. Record both misses red first.
2. Function literal: judge its parameters against the contextual function type. Its result is already judged at the returned expression: do not report it twice, nor move that refusal's location. A literal that cannot let its argument out (`(p: Pt) => p.x`) can be excused as T-P6-70 excuses a direct call; state the choice in the handoff.
3. Union of classes: keep, in the mapper, which class a variant record stands for, and check the keys of the record against that class's fields and the tag.
4. Measure the generality census; explain each changed row.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/wider-record-literals.test.ts` → exit 0: both misses refused `TSL-E214`, the same flows that drop nothing extracted
- [x] Hand-applied mutants of each new branch, each killed
- [x] The goldens and corpus `--check` commands and `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, or each changed row is explained
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- `packages/front/src/lower/expr.ts` is a §8.1 hub: local edits only.
- A mapped class must keep its journal entry on a rollback (`checkpointTypeMap`).

## Out of scope
- A plain record target (T-P6-69's decision).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T10:10Z · wf139-impl-T-P6-103 (resuming wf137-impl-T-P6-103) · in-progress → review
- Did:
  - `lower/expr.ts`: a function literal is judged by the class check of T-P6-67 after its body (`lowerLambda`), so what it returns keeps its own refusal and location. A function type that does not map as a whole is read as its parameters and its result, the awaited type of a promise (`signatureParts`), on both sides. A part that holds an `unknown` no longer stops the walk. `widerRecordFlow` checks a union's variant against the class it stands for (`droppedKey`).
  - `lower/module.ts` (`lowerFunctionLikeBound`): the same check for a literal that is a constant's value, a generic constant's instance or a service accessor. These never pass through `lowerLambda`.
  - `types/context.ts`, `types/map-type.ts`: the mapper keeps the class members of each registered union, journaled, so a rollback forgets them.
  - Tests: new `wider-record-literals.test.ts` (55), one declaration in `fixtures/panic-survivors/input.ts`, the pair list of `support/lower-panic-sweep.ts`.
- **The uncommitted change found in the worktree was unfinished work, not a mutant.** It split `certain(() => parameters)`, whose read ran outside the wrap; `lower-panic.test.ts` had failed on that line in the last front run of wf137. Committed as it was, later absorbed by `signatureParts`.
- **Two misses closed on resume, both extracted before with `z` dropped:**
  1. `export const f: (w: W) => Pt = (p: Pt) => p` (the red `constArrow` of wf137's last run).
  2. `export const f: (w: W) => Promise<Pt> = async (p: Pt) => p`: `Promise` has no TSIR type, so the literal's type did not map and nothing was related. Its caller's Lean was `asyncArrow { x := x.x, y := x.y }`.
- **Choice of instruction 2:** a literal that narrows its argument is refused even when it only reads it (`(p: Pt) => p.x`), as T-P6-95 decided for a named function value. The remedy is to leave the parameter unannotated or give it an interface type (`safeFree`, `safeInterface`, extracted).
- Acceptance:
  - `npx vitest run packages/front/test/wider-record-literals.test.ts` → exit 0, 55 passed
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check`, `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 each; no row changed
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → **exit 1**: 9799 of 9800 passed; the one failure is the load flake below. Box left unticked.
  - `pnpm check`: deferred to §9 step 5
- Cheap gates, exit 0 each: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-103`, `node scripts/drt-mutation.mjs --check-fresh`, `npx vitest run tests/vitest-projects.test.ts`. Check-steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 85-extract-callers, 88-census-generality-fresh with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` → exit 0 each. 26 files of `tests` and `packages/translate` → 340 passed, 3 failed (the known `evaluate-decision.differential` tests).
- Probes: 27 mutants on the new test file, `wider-record-parts` and `record-class-wider-value`; 25 killed:
  - literal: not judged → `mapArrow` and 21 more; constant not judged, arrow only, function expression only → `constArrow`, `constFunction`; judged before the body → `constReturned`
  - `signatureParts`: off for the target → `flat`; off for the value → `asyncParam`; an unmapped part drops the whole → `anyBeside`; rest flag lost → `restOfTarget`; no-signature guard removed → `anyBeside`; result not read → `asyncResult`; promise test off → `resultBeside`; inverted → `asyncResult`; `unknown` parts unmapped again → `holdsUnknown`
  - union: classes not read, path lost, only the last member kept → `field`; first class only → `reads`; key test inverted → `field`; tag of the source's union ignored → `otherTag`; tag filter off → `fieldB`; named union not noted, registered union not noted → `inline`, `aliased`; de-duplication off, rollback leaks → the unit test
  - Survivors, both judged equivalent: the `class` test of `noteClassMembers` removed (`variantClassesOf` keeps only what `recordClassOf` knows, and an interface is never that; the guard saves mapping plain members); the kind test in `lowerFunctionLikeBound` removed (a declaration has no contextual type; the guard saves the checker query).
  - After the first full round only `signatureParts` changed; its 6 affected mutants were run again, the others were not.
- About 35 scratch functions extracted besides: a union imported from a third module, through an import cycle, in a `Map`; nested, conditional, defaulted, sorted and method literals. None that drops a class's key is extracted.
- Hub `packages/front/src/lower/expr.ts`: clean, no other active task holds it. `widerRecordClassValue` is now exported; its signature is unchanged.
- Regenerated artifacts: unchanged. Spec: unchanged, no CCR (as T-P6-83, T-P6-95).
- Baseline-only: full check not run; front suite see *Flakes*.
- Flakes: `packages/front/test/scale-sweep.test.ts` > "10,000 interfaces, each with an object literal of its record …" (timing growth 6.19, bound 5) in the suite, beside another worktree's full check; 1-minute load 23.9 at the start of the suite, not recorded at the failure. Alone → exit 0, 32 passed, load 26.7 before and 19.7 after.
- Deviations: (1) the front suite acceptance box is unticked, for the flake; the suite was not run a second time (one whole suite per handoff). (2) `touches` amended on `main` four times: `lower/module.ts`; `panic-classes/input.ts`, replaced by `panic-survivors/input.ts`; `support/lower-panic-sweep.ts`. (3) In the sweep's list `class-heritage: typeText` is gone: `panic-survivors` now reaches that line first, and it is swept there. (4) `test/fixtures/wider-record-literals/**` is not used, the source is in the test. (5) When two unions share one declaration, the message can name the class of the other one (`CA` for `TA`); the refusal and its place are right.
- Open: none.
- Next: the review repeats §9 steps 1 to 4, then the train.
