---
id: T-P6-100
title: "`const x = xs[i]` over `unknown[]`, then `typeof x === \"string\"`: the emitted Lean reads the name as if it were already a string"
phase: P6
lane: translate
status: done
owner: wf136-impl-T-P6-100
claimed_at: 2026-12-23T13:16Z
size: S
priority: normal
depends_on: [T-P6-90, T-P6-97]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/types.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/test/unknown-element-names.test.ts"
  - "packages/translate/test/fixtures/unknown-element-names/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-100 — a name bound to an element of `unknown[]`

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by wf134-impl-T-P6-90.

## Goal
A name bound to an index read of `unknown` elements and narrowed by `typeof` emits Lean that compiles and agrees with Node, or is refused.

## Why
Measured with `noUncheckedIndexedAccess` on; extracted with no diagnostic, emitted with no refusal, rejected by Lean:

```ts
export function f(xs: unknown[], i: number): number { const x = xs[i]; if (typeof x === "string") return x.length; return -1 }
```

"Application type mismatch: The argument `x_some_2` has type `Unknown` but is expected to have type `JsString`". The declaration keeps the option the read returns, and the read of the name unwraps that option without taking the string out of the carrier. The failure is loud (the module does not build), never a wrong value. With the flag off, T-P6-90 keeps such a name refused (`TSL-E246`).

## Read first
- `narrow` in `packages/translate/src/expr.ts` (§8.1 hub), `declaredIndexKeepsOption` in `packages/translate/src/convert.ts`, T-P0-45, T-P6-90 (`bindName` in `packages/front/src/lower/stmt.ts`)

## Instructions
1. Record the failure red through the real compiler, for a string, a number, a boolean, `null` and `undefined`, and for a name of an array pattern.
2. An out-of-range read is the carrier's `undefined`, as an element that is `undefined` is.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/unknown-element-names.test.ts` → exit 0: Node-vs-Lean rows for each kind of instruction 1, out-of-range reads included
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/translate` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- The same names with the flag off.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T13:37Z · wf136-impl-T-P6-100 · in-progress → review
- Did: `undefined` is a value of the `unknown` carrier, so an element that is not there is `.undef` and no option is kept. `readsCarrierElement` (`types.ts`) is the one type question; `declaredIndexKeepsOption` (`convert.ts`) no longer keeps an option for such a read, and `emitIndex` emits `(getIndex xs i).getD .undef`. The name is then a local typed `unknown`, and the existing tests, matches and narrowings of the carrier apply. A read in place at a narrowed kind (`typeof xs[i] === "string" ? xs[i].length : 0`) goes through the kind's extractor (`carrierAt`). `v[k]` of a narrowed object had the same defect and has the same fix.
- **Wrong values on `main`, now refused TSL-E500.** The task calls the failure loud; two shapes that read the element in place at a type that is no kind of the carrier were silent. Run in Lean on the emission of `main`:
  - `xs[i] === undefined ? "undefined" : typeof xs[i]` gave "object" for `"ab"` (Node: "string")
  - `if (xs[i] === null || typeof xs[i] === "string") { const x = xs[i]; return x === null ? "null" : "string" }` gave "string" for `null` (Node: "null")
- Acceptance:
  - `npx vitest run packages/translate/test/unknown-element-names.test.ts` → exit 0, 5 passed. With the `src` of `main`: 4 of 5 fail ("Application type mismatch", "Type mismatch"); the control passes. Rows: string, number, boolean, `null`, `undefined`, array, object, `Date`, at in-range, out-of-range, negative, fractional, `NaN` and infinite indexes; names of array patterns, of a parameter pattern, `let`, closures and loops
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `npx vitest run packages/translate tests/vitest-projects.test.ts` → exit 0, 223 files, 3405 passed
  - `pnpm check` exits 0 → deferred to §9 step 5
- Mutations (each applied by hand, run on the new test): 18 of 18 killed. M16 survived the first run; the assertions on each operand of `isMonadic` were added for it.
  - the `let` keeps the option; the element branch of `emitIndex` removed; an absent element `null`; a property read not narrowed; the carrier always, or never, extracted; no refusal → the Node-vs-Lean rows, the text test
  - an option receiver not looked through → the chain test, the type-rule test
  - an alias of the receiver, of the option's payload or of the element not followed; an `unknown` receiver dropped; every array element taken as the carrier → the type-rule test
  - `isMonadic`: the branch, the narrowing, both operands, the receiver, the index removed → the type-rule test
- Gates, each → exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-100`; `--check` of `gen-tsir-goldens` (53), `gen-corpus-lean`, `gen-loop-examples`; `node scripts/drt-mutation.mjs --check-fresh`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 53, 74, 75, 76, 79, 83, 84, 85, 86, 88, 89; 13 root guard test files (524 passed).
- Those runs precede a rebase over plan commits only; the new test and `vitest-projects` were re-run after it, exit 0.
- Regenerated artifacts: unchanged. Flakes: none.
- hub packages/translate/src/expr.ts: clean (no co-holder on `main`).
- Deviations: `touches` amended on `main` (+`types.ts`) before the edit. The front refuses `xs?.[i]` over `unknown[] | undefined` and reads of a `Record<string, unknown>` (TSL-E101), so the optional receiver is tested on a TSIR module changed by hand; a `Record` read is unchanged.
- Open: T-P6-107 filed (and added to T-P6-EXIT): a constant whose initialiser binds such an element that is `null` or absent is still refused TSL-E502 by `model-run.ts`, which T-TRK-47 holds. Loud, never a wrong value.

### 2026-12-23T13:44Z · wf136-rev-T-P6-100 · review → in-progress (changes requested)
- Verdict: changes requested. The names of the task are right, and the wrong values of `main` are gone, but the branch refuses programs that `main` translates correctly.
- Findings:
  - [x] **F1 (regression, undisclosed).** With `noUncheckedIndexedAccess` off (the TypeScript default, and the setting of `fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json`), an element of `unknown[]` passed in place to an `unknown` parameter is now refused TSL-E500 ("an `unknown` element read at `option` has no narrowing of the carrier"):

    ```ts
    function show(v: unknown): string { return typeof v }
    export function call(xs: unknown[], i: number): string { return show(xs[i]) }
    ```

    `main` emits `show (Option.elim (getIndex xs i) .undef id)`; every row agrees with Node there, out-of-range reads and an element `undefined` included. Same for a local lambda's parameter and for `for (…; i < xs.length; …) n += len(xs[i])`. Cause: the front types the read `option (unknown)` (`uncheckedIndexReadType`, `packages/front/src/lower/expr.ts`), and `carrierAt` refuses every type that is neither the carrier nor a kind. "Out of scope: the same names with the flag off" covers names, not these reads. Accept that type in `carrierAt` so that the slot conversion still gives the carrier, or have the front keep `unknown` for such an element, which already admits `undefined` (then amend `touches` first, PROTOCOL §6 step 3). The same refusal hits a property passed in place, `isObj(v) ? show(v[k]) : "no"`, whose emission on `main` compiles (read, not evaluated).
  - [x] **F2.** Do not fix F1 by restoring the read of `main` for every use. With the flag off `main` is silently wrong on in-place tests: `xs[i] === undefined` is false for an element `undefined`, and `xs[i] === null` is the constant `false`. The branch refuses both; they must stay refused or agree with Node.
  - [x] **F3.** The tests have no fixture with the flag off, so neither F1 nor F2 is pinned. Add Node-vs-Lean rows for F1 (argument, lambda, loop; in range, `undefined`, `null`, out of range) and a row or a refusal for each test of F2, and give the mutation that kills each.
- Acceptance, re-run at e18895853:
  - `npx vitest run packages/translate/test/unknown-element-names.test.ts` → exit 0, 5 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `npx vitest run packages/translate` → not re-run (bounce on the probes); the next review runs it
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-100` → exit 0; `gen-tsir-goldens --check` 53 byte-identical. Tracker diff empty.
- Probes: two throwaway fixtures with the flag on (about 75 functions, 339 and 332 evaluated rows): no wrong value on the branch; `main` has wrong values or ill-typed Lean on many of the same functions. With the flag off: F1 and F2.
- Mutations: 8 independent, 8 killed (kept option, absent as `null`, no refusal, property not narrowed, `isMonadic` narrowing, dropped bindings, `unknown` receiver, optional receiver).
- Deviations: the `types.ts` amendment, the hand-modified TSIR for `xs?.[i]` and T-P6-107 are accepted. The TSL-E500 refusals with the flag on (`xs[i] === null || xs[i] === undefined` in place, a generic `T | undefined` read at `T = unknown`) replace wrong values, model failures or Lean that does not build: accepted.
- Baseline-only: not applicable, no full check.

### 2026-12-23T14:18Z · wf136-impl-T-P6-100 · in-progress → review (F1 to F3)
- **F1, F2.** Fixed in the front end, so that no option of an `unknown` element reaches the translator for a read in place: `uncheckedIndexReadType` (`packages/front/src/lower/expr.ts`) keeps `unknown` where the use takes `undefined`, since `unknown` admits it, as with the flag on. `carrierAt` is unchanged and still refuses an option.
  - F1: arguments, lambda arguments, loops, a generic call and `isObj(v) ? show(v[k]) : "no"` are emitted and agree with Node.
  - F2: `xs[i] === undefined` and `xs[i] === null` (and `!==`, and the same tests of a property) are emitted as tests of the carrier and agree with Node on every row.
  - Also emitted now, refused on `main`: `typeof xs[i]` (compared or switched on), `Array.isArray(xs[i])`, `ys.includes(xs[i])`. All have rows.
  - Names stay refused TSL-E246 with the flag off (out of scope), through `bindsName`. A battery of about 60 flag-off functions run through the `src` of `main` and of the branch: nothing `main` emits is refused.
- **F3.** New fixture `unknown-element-names/unchecked/` (flag off) and two tests: 25 functions with Node-vs-Lean rows (in range, `undefined`, `null`, out of range, negative, fractional, `NaN`), 4 refusals asserted with their codes.
- Mutations, 8 of 8 killed by `unknown-element-names.test.ts`:
  - the front keeps the option (F1) → every function with rows is refused TSL-E500, `argument`, `lambda` and `loop` included
  - the option read of `main` restored (F2) → `isUndef`, `notUndef`, `isNull` and `notNull` disagree with Node, one row each (`includes` left out of the fixture for this run, as the front refuses it under the mutant)
  - an absent element `null` → 17 functions and `includes` disagree with Node; `carrierAt` accepts an option → the refusal test
  - names taken too; the pattern half, then the declaration half of `bindsName` removed → the refusals of `refusedName` / `refusedPattern`
  - every element taken, not only `unknown` → the text test, and 50 tests of `packages/front/test/unchecked-index-uses.test.ts`
- Acceptance:
  - `npx vitest run packages/translate/test/unknown-element-names.test.ts` → exit 0, 7 passed
  - `npx vitest run packages/front packages/translate tests/vitest-projects.test.ts` → exit 0, 428 files, 13058 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm check` exits 0 → deferred to §9 step 5
- Gates, each → exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-100`; `--check` of `gen-tsir-goldens` (53) and `gen-loop-examples`; `node scripts/drt-mutation.mjs --check-fresh`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 53, 70, 71 (both), 72, 73, 74, 75, 76, 79, 83, 84, 85, 86, 88, 89.
- The suites and check-steps above precede the rebase over T-TRK-47 (merged). After it, each → exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan` and `--touches-diff`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, and `npx vitest run packages/translate/test/unknown-element-names.test.ts packages/translate/test/unchecked-index packages/front/test/unchecked-index tests/id-grammar tests/vitest-projects.test.ts` (8 files, 252 passed). The whole suites were not re-run on that base.
- Regenerated artifacts: unchanged. Flakes: none.
- hub packages/front/src/lower/expr.ts: clean, shared 2/2 with T-TRK-48 (`git merge-tree` against its branch f52843c85, no conflict); T-TRK-47, the holder at the amendment, merged meanwhile and the rebase over it had no conflict. hub packages/translate/src/expr.ts: clean (no co-holder).
- Deviations: `touches` amended on `main` (+`packages/front/src/lower/expr.ts`) before the edit. A second package: no estimate miss logged, one file.
- Open: with the flag off, `typeof xs[0] === "string" ? f(xs[0]) : …` into an `unknown` parameter stays refused TSL-E500, as on `main` (the front types the narrowed read as an option of `string`). Loud, never a wrong value.

### 2026-12-23T14:59Z · wf136-rev-T-P6-100 · review (second review, approved for the train)
- Verdict: approved (train). F1, F2 and F3 are closed. Rebased onto `main` 5f05d14e9 (no conflict); the gate below ran on the rebased tree.
- Acceptance, re-run:
  - `npx vitest run packages/translate/test/unknown-element-names.test.ts` → exit 0, 7 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `npx vitest run packages/translate` → exit 0 (in the gate run below)
  - `pnpm check` exits 0 → left to the merge train (§9.1)
- Probes, a throwaway fixture of about 85 functions run through the `src` of `main` and of the branch, rows compared with Node in Lean:
  - flag off: 181 rows evaluated, no wrong value on the branch, and nothing `main` emits correctly is refused. `main` has wrong values on `xs[0] === undefined ? show(xs[0]) : …`, on `while (xs[i] !== undefined)`, on `while (xs[i] !== null && …)` and on a generic `T[]` element tested against `undefined`.
  - flag on: 565 rows evaluated, no wrong value on the branch. The functions the branch newly refuses (TSL-E500) are, on `main`, wrong, model failures or Lean that does not build.
- Mutations, 9 independent: 7 killed (`bindsName` inverted; comparisons keep the option; `typeof` keeps the option; `carrierAt` never refuses; the absent element another value; the `unknown` receiver dropped; the fixture with the flag on). 2 survivors, both accepted:
  - `isUnknownType(type)` for `isUnknownType(element)`: no alias of `unknown` reached the read in the fixture's `aliased`, which passes under it; taken as equivalent.
  - an `unknown` element accepted without `takesAbsent()`: the whole front suite passes too (9651). It only accepts more programs (`return xs[i]`, an arrow body, a property value, a branch of `?:`), and every such row agrees with Node. The guard is the one of `main`, kept: an over-refusal, not a wrong value.
- Pre-merge gate, each → exit 0: `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan`; `check-plan --touches-diff T-P6-100`; `--check` of `gen-tsir-goldens` (53), `gen-corpus-lean` (158), `gen-loop-examples`; `drt-mutation --check-fresh`; `npx vitest run tests/vitest-projects.test.ts tests/mutation-scope.test.ts tests/t-p5-08-adapter-boundary.test.ts packages/tsir packages/translate` (266 files, 5552 passed); `npx vitest run packages/front` (205 files, 9651 passed); check-steps 53, 70, 71 (both), 72, 73, 74, 75, 76, 79, 83, 84, 85, 86, 88, 89. The train-bounce guards are all in those runs.
- R4: no regenerated artifact listed, none changed. Tracker diff empty.
- hub packages/front/src/lower/expr.ts: clean (`git merge-tree` against the branch of T-TRK-48, exit 0). hub packages/translate/src/expr.ts: clean (no co-holder).
- Deviations: the `touches` amendment is on `main` and accepted. The whole suites not re-run by the implementer after its rebase: run here.
- Open, not of this task and not filed: with the flag off, `show(first(xs, i))`, where `first<T>(vs: T[], i: number): T | undefined` is called at `T = unknown`, emits Lean that does not build (an option passed to an `unknown` parameter), on `main` as on the branch. Loud, never a wrong value.
- Baseline-only: not applicable, no full check run here. Flakes: none.

train: ready

### 2026-12-23T15:46Z · wf136-train-3 · review → done (merge train, §9.1)
- full gate: train wf136-train-3, `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "all steps passed"; vitest 655 of 656 files, 18201 passed, 3 failed: the 3 known `evaluate-decision.differential` tests (ratchet: 0 unexpected failures); baseline-only: yes. It skips check-step 68 and the Stryker-starting test files (§14).
- Train: T-P6-96, then T-P6-100, stacked on `main` 5f05d14e9 without conflict; the gate ran on the top of the stack, 397faf0c3. This task is the second of the two. After the gate only the two task files change.
- R4 on the top of the stack: no carried task lists a regenerated artifact; `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `drt-mutation.mjs --check-fresh` → exit 0, so there is no regeneration commit.
- Flakes: none.
