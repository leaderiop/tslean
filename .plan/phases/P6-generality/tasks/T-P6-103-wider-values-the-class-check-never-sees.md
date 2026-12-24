---
id: T-P6-103
title: "A wider record value narrowed to a record class by a function literal's own parameter type, or by a union of classes below the value, is judged"
phase: P6
lane: front
status: done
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
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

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

### 2026-12-24T10:27Z · wf139-rev-T-P6-103 · review → in-progress (changes requested)
- Verdict: **changes requested**, for two missing tests. No wrong behaviour was found in the code: both misses of the task are refused and nothing that drops no class key is refused.
- Findings:
  - [x] **F1 (test gap, soundness guard): the rest flag of `signatureParts` (`lower/expr.ts`) set for every function survives.** Only its loss was mutated. Mutation: `...(rest ? { rest: true } : {})` → `rest: true` → 95 passed over the three wider-record files. It is not equivalent: `export const listFirst: (ws: readonly W[], n: number) => Promise<number> = async (ps: readonly Pt[]) => ps.length` is refused `TSL-E214` on the branch and **extracted** under the mutant (a last array parameter is taken for a rest one). Add this row to `wider-record-literals.test.ts`.
  - [x] **F2 (test gap, soundness guard): `signatureParts` for the value when the target maps as a whole survives its removal.** Mutation: `scratch.map(part, node) ?? signatureParts(ctx, scratch, part, node)` → the second operand only when `scratch.map(target, node)` is `undefined` → 95 passed. It is not equivalent: `export const toVoid: (w: W) => void = async (p: Pt) => { return }` and `export const toUnknown: (w: W) => unknown = async (p: Pt) => p` are refused on the branch and **extracted** under the mutant. Add a row for one of them.
  - Not blocking: the comment line added above `WIDER_VALUE_KINDS` is about twice as long as its neighbours; wrap it. No test has a literal at a service accessor, which the entry above says is covered: it shares the path of a constant.
- Step 1: diff inside `touches` on `main` (`--touches-diff` → exit 0, 8 paths), no tracker edit, out of scope respected, hub edits local. Deviations 1 to 6 accepted; for (3), the sweep's own test passes and fails when the new fixture declaration is removed.
- Step 2, my own runs at dd16cd18a:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 212 files, 9800 passed, record 078cc8a44531499d. The box is ticked from this run; `scale-sweep.test.ts` passed in it.
  - `npx vitest run packages/front/test/wider-record-literals.test.ts` → exit 0, 55 passed
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check`, `tsl-census.mjs --corpus generality --check`, `drt-mutation.mjs --check-fresh` → exit 0 each
- Step 3, probes: about 70 scratch functions, extracted with `packages/front/src` of the branch, and of `main` for comparison. Every narrowing at a class is refused, except a union inside a value flowing to a union of classes (`{ h: WTA | WTB }` to `{ h: TA | TB }`, and in an array, a parameter, a result): extracted, then refused by the translator with `TSL-E512` "has no conversion", so nothing is dropped silently. `async (w: W): Promise<W> => w` at `(w: W) => PromiseLike<Pt>` or `=> Pt | Promise<Pt>` is extracted with the result `W`, `z` kept; its callers are refused.
- Step 3, mutations: 21 of my own, 17 killed, 4 survivors: F1, F2, and two judged equivalent (a function with `hooks` not judged: only constructors have them; `signatureParts` tried before `elementwiseTarget`: differs only for a type both callable and number-indexed).
- Step 4: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs` → exit 0; check-steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 85-extract-callers, 88-census-generality-fresh → exit 0 each; the 8 train-bounce files → exit 0, 312 passed.
- Full check: not run (no approval). Baseline-only: not measured.
- Next: add the two rows, show each mutant killed, then back to review. A test-only diff needs the new file's run, the two mutants and the pre-merge gate.

### 2026-12-24T10:36Z · wf139-impl-T-P6-103 · in-progress → review
- Did (commit 073a93121; tests, and one comment in `src`):
  - F1: row `listFirst`, an async literal whose last parameter is an array, refused at `(param 1)[]`.
  - F2: rows `toVoid` and `toUnknown`, async literals at positions that map as a whole, both refused at `(param 1)`.
  - Not blocking: the comment above `WIDER_VALUE_KINDS` is wrapped. A literal at a service accessor has its own test: one that drops `z` is refused, one that drops nothing is extracted.
- Mutations, by hand, on `wider-record-literals.test.ts` (59 tests); 3 run, 3 killed:
  - `...(rest ? { rest: true } : {})` → `rest: true` → `listFirst`
  - `signatureParts` for the value only when `scratch.map(target, node)` is `undefined` → `toVoid`, `toUnknown`
  - a literal that is a class property's initializer not judged (`lowerFunctionLikeBound`) → "the accessor of a service is judged as a constant is"
- Acceptance and gates, exit 0 each:
  - `npx vitest run packages/front/test/wider-record-literals.test.ts` → 59 passed; with `wider-record-parts`, `record-class-wider-value` and `lower-panic` → 249 passed
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → 212 files, 9804 passed, record 0ef3d777a456a252
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check`
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-103`
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 85-extract-callers, 88-census-generality-fresh (the generality census `--check`)
  - `pnpm check`: deferred to §9 step 5
- Hub `packages/front/src/lower/expr.ts`: only the comment changed since the review. Regenerated artifacts: unchanged. Spec: unchanged.
- Baseline-only: full check not run. Flakes: none; `scale-sweep.test.ts` passed in the suite.
- Deviations: the branch is not rebased; `main` is ahead by one plan commit (ad1c9b78e).
- Open: none.
- Next: the review of this diff, then the train.

### 2026-12-24T10:49Z · wf139-rev-T-P6-103 · review → review (approved, train)
- Verdict: **approved (train)**. F1 and F2 are closed, and so are the two points that did not block.
- Tree: d0964a8dae130b6b95dceefeb25327ab51928343, rebased onto `main` 55937fde0 without a conflict. Under `packages`, the diff since the first review is test rows and one wrapped comment. The new commits of `main` are plan commits only.
- Step 1: `node scripts/check-plan.mjs --touches-diff T-P6-103` → exit 0, 8 paths; no tracker edit.
- Acceptance and pre-merge gate, my own runs on the rebased tree, exit 0 each:
  - `npx vitest run packages/front/test/wider-record-literals.test.ts` → 59 passed
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → 212 files, 9804 passed, record ca7741b3be485104
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/tsir` → 40 files, 2134 passed, record a338f4fe674dd829
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check`, `tsl-census.mjs --corpus generality --check`, `drt-mutation.mjs --check-fresh`
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 85-extract-callers, 88-census-generality-fresh
  - the 8 train-bounce files → 312 passed
- Mutations on the new test file: 9 run, 9 killed:
  - rest flag always set → `listFirst`; rest flag inverted → `listFirst`, `restOfTarget`, `restOfBoth`, `restSecond`
  - value read by `signatureParts` only when the target does not map → `toVoid`, `toUnknown`; never → these, `listFirst`, `asyncParam`, `asyncResult`
  - a literal at a service accessor not judged → its own test
  - result always `unknown` → `asyncResult`, `resultBeside`; first parameter only → `restOfTarget`, `restOfBoth`, `restSecond`; `lowerLambda` not judging → 23 tests; `keepUnknown` off → `holdsUnknown`
- Probes: 9 scratch declarations. An array parameter between two others, an async function expression at `void`, an async rest parameter and a `Promise<unknown>` result are refused `TSL-E214`; an async literal passed as an argument is refused `TSL-E406`; the 4 that drop nothing are extracted.
- R4: the task lists no regenerated artifact; the `--check` forms above show none changed.
- Hub `packages/front/src/lower/expr.ts`: local edits only.
- Baseline-only: full check not run; it is the train's (§9.1), so its acceptance line stays unticked. Flakes: none.
- Deviations: none new. Open: none.

train: ready

### 2026-12-24T11:29Z · wf139-train-1 · review → done
- full gate: train wf139-train-1, `TSL_CHECK_PROFILE=ci pnpm check` (heavy-run queue, `--train`) on the stack top 35f62b412 (main 55937fde0 + T-P6-104 + T-P6-103) → exit 1; the vitest step is the only one not green: 671/673 files, 18568/18572 tests. 3 failures are the baseline KNOWN-FAILURE evaluate-decision.differential tests; 1 is the load flake below. Every other check-step ok. Baseline-only: no (baseline plus one flake). It counts as green under §7 and §11 rule 10, which is what ticks the "`pnpm check` exits 0" line.
- Load flake: `packages/front/test/scale-sweep.test.ts` > "20,000 interfaces in one module are extracted within 20 s", its host quotient 4.13 against a bound of 4. 1-minute load 10.73 sampled during the vitest step (not at the test itself). Rerun alone, the whole file: exit 0, 32 passed, load 2.64 before and 3.56 after.
  - Because T-P6-103 changes `types/context.ts` and `types/map-type.ts`, the case was also measured 5 times each, alternating, at load 13 to 17 (`TSL_SCALE_LOG`): host quotient 1.70 to 3.50 with the stack's front sources, 3.32 to 3.68 with main's; all 10 runs exit 0. No slowdown from this train.
- Main moved during the gate by 86995756e only (a plan commit, no code): rebased onto it without a conflict; the tree outside `.plan/` is the gated one; `check-plan.mjs` and `tests/check-plan.test.ts` rerun on the final stack.
- R4: no carried task lists a regenerated artifact; check-steps 72, 74 and 88 are ok in the gate. Nothing regenerated.
