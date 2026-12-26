---
id: T-P6-232
title: "A cast in a module constant that asserts a false tag is emitted and Lean rejects the module"
phase: P6
lane: translate
status: done
owner: wf182-impl-T-P6-232
claimed_at: 2026-12-25T23:29Z
size: S
priority: normal
depends_on: [T-P6-222, T-P6-223]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/fixtures/mutation-model-run/harness.ts"
  - "packages/translate/test/constant-long-text.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/mutation-model-run-exprs.test.ts"
  - "packages/translate/test/mutation-model-run-stmts.test.ts"
  - "packages/translate/test/constant-false-tag-cast.test.ts"
  - "packages/translate/test/fixtures/constant-false-tag-cast/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-232 — false tag cast in a constant

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf178-impl-T-P6-223, from its probes. Loud (the module does not elaborate), never a wrong value.

## Goal
A module constant whose initialiser casts a record to a variant whose tag it does not have is a located refusal, as a constant that reads a false claim is.

## Why
```ts
interface S { readonly _tag: string; readonly v: number | undefined }
type A = { readonly _tag: "A"; readonly v: number | undefined }
type U = A | { readonly _tag: "B"; readonly v: number | undefined }
const tagOf = (a: A): string => a._tag
const Q: S = { _tag: "Q", v: 1 }
export const bad: string = tagOf(Q as A)
export const all = (u: U): string => u._tag
```

T-P6-223 checks the tag where the cast rebuilds the record (`expr.ts#emitExpr`, `claimsTag`), so the emitted initialiser is a model failure. The reference run (`model-run.ts`, the `assumeCast` case) judges a cast by `claims`, which looks at a stored union only, and answers that the constant completes: the proof `rfl` fails and Lean rejects the module. Before T-P6-223 the constant was the wrong value "A". A type predicate that claims the same is refused already (`claimsContents`).

## Read first
- `packages/translate/src/model-run.ts`: the `assumeCast` case, `claims`, `claimsContents`, `holds`
- `packages/translate/src/expr.ts`: `claimsTag`, `recordTags`, the `cast` branch of `emitExpr`

## Instructions
1. Red first: the constant above, a list cast to a list of variants, a record inside a record, an optional value; and a cast to a record that holds the tag as a literal field (`holds` compares the kind of a literal only).
2. Judge a cast by the same rule as the emission: the tag, at any depth, that the asserted type says and the operand's type does not.
3. A true cast stays emitted.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/constant-false-tag-cast.test.ts` → exit 0, red before the fix, and the module of the fixture elaborates in real Lean
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The value of a cast inside a function, which T-P6-223 checks.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T23:38Z · wf182-impl-T-P6-232 · in-progress → review
- Did: one answer decides what is checked of a value where it lands. `expr.ts#landingClaims` is the part of `emitExpr` that decided it, taken out unchanged; `emitExpr` emits the checks from it, and `checkedClaims` gives the reference run the types the value must be of. `model-run.ts#judged` asks it for every expression, so the run has no rule of its own for a cast or a claimed container (`claimsContents` and `isContainer` are deleted). `holds` asks the tags of a record of `recordTags`, literal fields included.
- The cause was wider than the cast. A type predicate that claims a record whose tag is a literal field, a `filter`, a `find` and a spread of such a record had the same gap: emitted, and rejected by Lean. The run also refused constants that Lean computes: a false claim that nothing asks about (`isA(s) ? vOf(s) : 0`, `s._tag === "A"`). Both sides are covered.
- What the consumer says of a value now reaches the run as it reaches the emission: a name (`named`, and `namedType` for the type the local is held at), an assignment (`local`), a dropped value, the left of a `&&`, the receiver of a read and a spread record (`lands: false`).
- Commands, all exit 0 on the final tree (branch from main ac4d1c113):
  - `npx vitest run packages/translate/test/constant-false-tag-cast.test.ts`: 2 passed. With `expr.ts` and `model-run.ts` of ac4d1c113: 1 failed (`liedVariantCast` is emitted). 126 constants: 45 refused, and Lean rejects exactly those with the run switched off; 81 emitted, each Node's value in real Lean.
  - 135 affected test files (`packages/translate/test`: every file that names constants, predicates, `assumeCast` or `TSL-E502`, all `mutation-expr-s*`, the guards; and `tests/vitest-projects.test.ts`), `--maxWorkers=4`: 2469 passed.
  - `gen-corpus-lean.mjs --check` (158 files byte-identical), `gen-loop-examples.mjs --check`, `drt-mutation.mjs --check-fresh`, `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-232` (13 paths, all inside), the 17 static steps of §9.2 rule 3.
- Probes (4 throwaway modules, 320 constants, each run in Node and in real Lean, the answer of the run compared with Lean's): before, 91 disagreements; after, 1, which is T-P6-243. (A line `gMapCb` is the probe's: it does not print the module of the externals.)
- Mutants applied by hand, 27, 26 killed, `mutation → killing test` (the rows of `constant-false-tag-cast.test.ts` unless named):
  - `holds` without the tags; `judged` always true; a cast not judged; `claims` of a container, of a rebuilt record, of an asserted type left out → `liedVariantCast`, `liedVariantClaim`, `liedNestedClaim`
  - a cast without `assumed` → `liedOptionalDirectCast`; a spread, a `spreadUpdate`, a `spreadMerge` unchecked, their record landing → `liedSpreadClaim`, `liedJoinedClaim`; the result of a claimed function unchecked → `liedResultClaim`
  - `named`, `local`, `lands: false` (a statement, the left of `&&`, a receiver) left out, `asStored` never, `asStored` judged, the kind as read, no receiver for a tag test → a `kept…` row; `namedType` left out → `liedNamedClaim`; no type of a local → `liedPassedClaim`
  - `asked` that rethrows a refusal → `mutation-model-run-exprs`; that swallows every error → `mutation-model-run-stmts`
  - survivor: the memo of `claimsOn` always recomputed. Equivalent: it only saves work.
- Changed tests: the hand-built records of `mutation-model-run/harness.ts` now have a declared type (`recordT`), since the emission reads it. The row "an assignment to an unknown local is undecided" became the internal error of the flow sites, which is asked first; the unreachable guard in `Run.assign` is gone. `conversion-point-guard.test.ts` pins `landingClaims` as the one caller of `conversion(` in `expr.ts`, and allows the site read of `checkedClaims`, which emits nothing.
- hub `packages/translate/src/expr.ts`: clean (`git merge-tree` with tsl/T-P6-225-container-of-a-claimed-record, exit 0).
- Filed: T-P6-243, a **silent wrong value** on main, another cause: `{ _tag: t as "A", v: 1 }` builds the variant whatever the text `t` is, in functions too.
- Deviations: `pnpm check` deferred to the sentinel (§9.2). Touches grew at the claim by `expr.ts` (the rule had to be shared, not copied) and five test files. The claim waited 2 h 20 min for `model-run.ts` (T-P6-216) and for a slot of the hub.
- For the reviewer: `landingClaims` is a move; `git diff --color-moved` on `expr.ts` shows it. T-P6-225 changes `checkHeldRecord` and its neighbours: whoever lands second runs both test files again.

### 2026-12-25T23:45Z · wf182-rev-T-P6-232 · review → in-progress (changes requested)
- Reviewed on the branch rebased onto main 53a12dd97. One defect in the code; everything else holds.
- [ ] **F1: a true program is refused with a false reason** (`model-run.ts#callExpr`). The branch removed the guard `this.leanTypeOf(fn.result) !== this.leanTypeOf(e.type)` before `!this.holds(result, e.type)`, and the handoff does not say so. A value-returning function called at `() => void` now "leaves the verified model: calling `g` … (a result of a type it does not have)" (`TSL-E502`), where nothing is claimed of the function and JavaScript drops the value. On main, and with the guard back, the refusal names the real cause (`TSL-E507 uses f, which the translator refused (TSL-E512)`). It is refused both ways, so no wrong value.
  ```ts
  const callIt = (g: () => void): number => { g(); return 3 }
  function f(s: number): number { return callIt(() => s) + 1 }
  export const c: number = f(1)
  ```
  Also with a declared function passed, `g?.()`, `(n: number) => void`, a list of `() => void`, `num5 as () => void`, `const g: () => void = () => s`.
  Fix by the rule of the task: the emission checks a result only where `expr.ts#claimedResult` has a step (`sameHeldType` of the declared result and the type of the call), so the run judges it only there: take that answer, or at least put the guard back. The guard put back passes `constant-false-tag-cast`, `mutation-model-run-exprs`, `mutation-model-run-stmts` and `constant-long-text`, and every probe below.
- [ ] **F2: a row for F1.** No test tells the two apart. Add one that asserts the refusal of the constant above is the `TSL-E507` one, and that the guard removed kills.
- Acceptance re-run, exit 0: `constant-false-tag-cast.test.ts` (2 passed), `gen-corpus-lean.mjs --check`. Cheap gates: `typecheck:packages`, front hygiene, `check-plan`, `--touches-diff` (13 paths inside), the 17 static steps (exit 3, their pass), every source guard with `tests/vitest-projects.test.ts` (274 passed). Tracker diff empty.
- Probes: 3 throwaway modules, about 300 constants (some 80 of them refused for a cause of their own), run in Node and real Lean, with the run on and off: 0 disagreements between the run and Lean on the branch; the second module alone has 34 on main.
- Mutants: 16 by hand, 15 killed; the survivor is the guard of F1 put back.
- Not run, since the outcome is not an approval: the `packages/translate` suite and the rest of the pre-merge gate.

### 2026-12-25T23:56Z · wf182-impl-T-P6-232 · in-progress → review (F1, F2)
- F1: my mistake, and I should have named the removed guard in the first handoff. Fixed by the rule, not by putting the guard back: `expr.ts#checksResult` is the emission's own answer (`claimedResult` has a step), and `Run.callExpr` judges the result only there. `claimedResult` now takes the call, so both sides read the declared type of the callee in one place (`localType`).
- The guard of main also missed a function a module constant holds (`const held: (n: number) => W = ofQ`): the emission checks its result, the run looked at local callees only, and the constant was emitted and rejected by Lean. Covered by the same answer (`liedConstantResultClaim`).
- F2: a third test over `dropped.ts`: 7 constants that call a value-returning function at `() => void` (the forms of the finding), each refused `TSL-E507` because of `TSL-E512`; 2 with a function that gives none, Node's value in Lean; 1 whose claim the emission itself refuses (`TSL-E500`), named as that. New rows in `input.ts`: a function in an option, a function a constant holds. 130 constants there: 47 refused, exactly those Lean rejects with the run off.
- Commands, all exit 0. The wide run and the generators other than the corpus ran before the last code commit, which only moves `checksResult` a few lines up in `expr.ts`; after it: `typecheck:packages`, `gen-corpus-lean.mjs --check`, `check-plan.mjs`, `--touches-diff` and 21 test files (the task's, `mutation-model-run*`, `constant-long-text`, `array-claimed-nils`, every source guard), 906 passed.
  - `npx vitest run packages/translate/test/constant-false-tag-cast.test.ts`: 3 passed.
  - 148 affected test files, `--maxWorkers=4` (`packages/translate/test`: every file that names constants, predicates, `assumeCast` or `TSL-E502`, all `mutation-expr-s*` and `mutation-model-run*`; every source guard of `tests/` and of the packages; `tests/vitest-projects.test.ts`): 2933 passed.
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-232` (14 paths, all inside), `gen-corpus-lean.mjs --check` (158 byte-identical), `gen-loop-examples.mjs --check`, `drt-mutation.mjs --check-fresh`; the 17 static steps of §9.2 rule 3 (exit 3, their pass).
- Mutants by hand, 7 of 7 killed by `constant-false-tag-cast.test.ts`, `mutation → row`:
  - the guard removed, as in F1 (every local function value judged) → `droppedLambda`; every call judged → `droppedLambda`
  - no result judged → `liedResultClaim`; only a local callee → `liedConstantResultClaim`; a claim the emission refuses judged → `unreadClaim`
  - `claimedResult`: an option of a function not unwrapped → `liedMaybeResultClaim`; no step emitted → the control
- Probe (throwaway, 18 constants: a claimed result of an option, both nils, a union of kinds, `unknown`, a tagged union, a list, and three functions at a wider type): the run refuses 8, and Lean rejects exactly those 8 with the run off.
- hub `packages/translate/src/expr.ts`: clean (`git merge-tree` with tsl/T-P6-225-container-of-a-claimed-record, exit 0; with `main` too).
- Filed: T-P6-259, another cause, on main too: `held()` of a zero-argument function a module constant holds is emitted without `()`, and Lean rejects the module (loud).
- Deviations: `pnpm check` deferred to the sentinel (§9.2).

### 2026-12-26T00:20Z · wf182-rev-T-P6-232 · review → done (approved)
- F1 and F2 are closed, by the rule and not by the old guard: `checksResult` is the emission's answer, and `callExpr` asks it for every callee.
- Reviewed on the branch rebased onto main 2778b82cb. Acceptance, exit 0: `constant-false-tag-cast.test.ts` (3 passed; with `expr.ts` and `model-run.ts` of main 2 of 3 fail), `gen-corpus-lean.mjs --check`.
- Probe (throwaway, removed): about 110 constants, claimed results of nine kinds, of an option, of a constant and of a parameter, claimed and cast functions passed on, casts in tests, spreads, loops and `??`, run in Node and in real Lean with the run on and off. The run refuses 29, and Lean rejects each of them with the run off; main leaves 12 of those to Lean. Lean rejects three more constants, on main too: the result a predicate claims of a **module function** is not checked by the emission. Another cause, loud: filed as T-P6-262.
- Mutants by hand, 27, 26 killed, over 16 test files: `checksResult` always, never, of locals only; `claimedResult` without the option unwrapped; each part of `checkedClaims` and of the `drops` rule left out; `judged` by one claim only; `asked` that rethrows; the kind, `namedType`, the held types, `named`, `local` and each `lands: false` left out; the receiver; the cast not judged, not claimed; the tags in `holds` and in `spreadOf`. All by `constant-false-tag-cast` but the refused conversion (`field-added-by-predicate`) and the claim of a cast (`claimed-nil-constant`). Survivor: `assumed` not passed to `Run.value`; equivalent, `value` reads only `held` of what its consumer says.
- Pre-merge gate on the rebased tree, exit 0: `heavy.mjs --kind suite -- npx vitest run packages/translate` (4246 passed, 305 files, record 0ef73a0f0eff9740), `typecheck:packages`, front hygiene, `check-plan`, `--touches-diff`, `gen-loop-examples.mjs --check`, `drt-mutation.mjs --check-fresh`, steps 53 and 75, every source guard, the eight listed test files, the digest row of `verify.test.ts`; the 17 static steps (exit 3, their pass).
- hub `packages/translate/src/expr.ts`: clean (`git merge-tree` with tsl/T-P6-225-container-of-a-claimed-record). T-P6-225 lands second: it runs `constant-false-tag-cast.test.ts` again after its rebase.
- baseline-only: yes. Full check: deferred to the sentinel (§9.2).
