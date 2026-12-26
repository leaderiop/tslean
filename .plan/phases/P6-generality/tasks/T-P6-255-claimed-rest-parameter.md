---
id: T-P6-255
title: "A function that a type predicate claims takes a rest list is called with one Lean list: `f(1, 2)` gives another value than Node"
phase: P6
lane: translate
status: done
owner: wf186-impl-T-P6-255
claimed_at: 2026-12-26T05:57:51Z
size: S
priority: critical-path
depends_on: [T-P6-225]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/claimed-rest-parameter.test.ts"
  - "packages/translate/test/fixtures/claimed-rest-parameter/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-255 — claimed rest parameter

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf183-impl-T-P6-225, from a probe. Silent: another value than Node, with no refusal. Older than T-P6-225 (the direct call of a local has no container in it).

## Goal
A claim that changes how a function takes its arguments (a rest list where it is declared with one list, or the reverse) is refused where the function is used at the type claimed.

## Why
```ts
type L = (xs: readonly unknown[]) => number
type R = (...xs: readonly unknown[]) => number
const isR = (f: L, n: number): f is R => n > 1
export function rLocal(n: number): number { const f: L = (xs) => xs.length; if (isR(f, n)) return f(1, 2); return 0 }
```

`f(1, 2)` is emitted as `f (TsLean.List.ofArray [1, 2])`, which is 2. In Node `xs` is the number 1 and the result is `undefined`. The same holds of a name given to `f`, of `f` passed where an `R` is taken, of the elements of a `readonly L[]` claimed `readonly R[]`, and of the field `f` of a record.

`L` and `R` have one Lean type, `List Unknown → JsResult ε JsNum`, so `expr.ts#sameHeldType` says that nothing is claimed. The conversion of a value that lands asks one thing more, `convert.ts#restMarks`: a rest list is not the parameter of a function that takes one list. A claim does not ask it.

Added 2026-12-26 by wf185-impl-T-P6-255, from probes on the branch of T-P6-225. Also silent, with the same cause:
- **A constant whose initialiser takes other parameters than its type says**, with no claim: `const f: (...xs: readonly unknown[]) => number = (x) => (typeof x === "number" ? 1 : 2)`; `f(1, 2)` hands `x` the list, so it is 2 in Lean and 1 in Node. The constant is a function of the module, which `localType` does not know.
- **An `Effect` that holds the function** (`e is Effect<R>` of an `Effect<L>`): `convert.ts#restMarks` answers nothing for a library type, so it needs a case for its arguments (`touches` +convert.ts, held by T-P6-234 on this date).
- **A variant of a tagged union**: `sameShape`, `classNarrowing` and `memberFieldReceiver` compare Lean types without the marks. So does the comparison by which `emitExpr` passes a claimed container as it is stored.

A `call` has no type for its callee, and the front-end has packed its arguments by the type claimed. The packed list has the span of the call, which no written argument has, so the two are told apart: `f([1, 2, 3])` of an `f` claimed an `R` is 3 in Node and can be emitted.

## Read first
- `packages/translate/src/expr.ts`: `sameHeldType`, `claimsTag` (the case of a function), `claimedContainer`, `elementNarrowing`; `packages/translate/src/convert.ts`: `restMarks`, `conversion`
- `packages/translate/src/held-types.ts`: `sameType`, the same question about two TSIR types
- `packages/translate/test/fixtures/field-added-by-predicate/refused.ts`: `fnRest`, `fnRestInto`, `fnRestFixed`

## Instructions
1. Red first: the forms above, each direction of the claim, a cast (`f as R`), a function inside a list, a tuple, a map, a record and an option, and a call through `?.`.
2. Let the one comparison of a held type with a claimed one include the marks, in both files. Do not add a case per use.
3. A claim that leaves the marks as they are keeps its emission.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/claimed-rest-parameter.test.ts` → exit 0, red before the fix; the forms that stay emitted give Node's value in real Lean
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A spread argument (T-P6-249).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T06:12Z · wf186-impl-T-P6-255 · in-progress → review
- Did: `expr.ts`: `sameCalls` (the marks of `convert.ts#restMarks`) is part of the one comparison of two Lean types, `sameLeanType` and the new `sameTypeText`, so of each reader: a claimed container, an element, `sameShape`, `classNarrowing`, `memberFieldReceiver`, the container passed as stored, and a read narrowed to a nil that lands at its own option (`heldNilLands`). `claimedFunction` asks it of a function of the module. `convert.ts#restMarks` looks into a library type. `held-types.ts`: `sameType` compares `rest`; `passedTo` takes the arguments of a call back one by one and gives them as the callee is declared, or marks the call, which is refused (`TSL-E500`). The import guard lists `restMarks` for `expr.ts`.
- Beyond the draft: (1) `heldNilLands` was silent too: an `L | undefined` claimed to be `undefined` and passed where an `R | undefined` is taken gave 3 where Node gives 1; it is now a model failure when the function is there (`nilPassed`, `nilNamed`). (2) A list the front-end makes has the whole place of the call: the draft compared the start only, which the receiver of a method shares. (3) Two module constants that call, so that the reference run is compared too.
- Acceptance:
  - `npx vitest run packages/translate/test/claimed-rest-parameter.test.ts` → exit 0, 3 passed; on the `src` of main before the fix: 3 failed of 3 (run on the test before `nilPassed` and `nilNamed` were added).
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical.
  - `pnpm check` exits 0 → deferred to the sentinel (§9.2), not run.
- Gates (exit 0 each): `pnpm typecheck:packages`; `check-front-hygiene.mjs`; `check-plan.mjs`; `check-plan.mjs --touches-diff T-P6-255` (11 paths inside); `gen-tsir-goldens.mjs --check`; `gen-loop-examples.mjs --check`; `drt-mutation.mjs --check-fresh`. The 17 static steps of §9.2 rule 3 with `run-check.mjs --step`: exit 3, the partial pass. 41 affected test files, `mutation-expr-s01` to `s10`, the translate guards that read `src` and `tests/vitest-projects.test.ts` included: exit 0, 802 passed. The whole translate suite, the `*guard*` files of the other packages and the digest of the corpus report were not run: they are the reviewer's.
- Tree: 6514e87a26a0966053c62e383ba8daab3f23044f (83d63c8b3, before this entry); base af80fe923
- Baseline-only: not measured (no full check)
- Probes: 30 hand-applied mutants, 28 killed by the task's test. Two survive it:
  - `claimedFunction` answers for every claim, not only one that changes the marks: killed by `mutation-expr-s02.test.ts` ("is not a thunk when the read's own function type takes a parameter"). Run on the draft before the rebase; the function has not changed since.
  - `passedTo` takes any last argument the front-end made for the packed list: equivalent, as `lowerRestArguments` always puts the list last. The test of the kind is also what narrows the type.
  - Killed: the marks in `sameLeanType`, `sameTypeText`, `sameShape`, `classNarrowing`, `memberFieldReceiver`, `heldNilLands`, the landing of a claim (and its inversion), `plan`, `sameType`, `restMarks` of a library type; `claimedFunction` off; the refusal off; `functionType` without `rest`; no functions of the module; `isMade` never, always, by start, by end, with an empty span; each condition of `passedTo`.
- Neighbours probed: a generic function given a rest function, a function read after a negated claim, calls inside arguments, recursive records claimed one level unrolled: emitted, Node's value. A constant whose initialiser takes a rest list where its type has parameters is refused by the front-end (`TSL-E230`), as are sets of functions, promises of them, and errors of an `Effect` that hold one. So `effect.ts#sameLean`, which compares without the marks, was reached by no probe.
- Regenerated artifacts: unchanged
- Flakes: none
- Hubs: hub packages/translate/src/expr.ts: clean (`git merge-tree` with `tsl/T-P6-247-binder-of-a-number-field`; only `fixtures/README.md`, append-only, conflicts). The import line conflicted with T-P6-234 when the draft moved to main; both names are kept.
- Deviations: 1. `touches` at the claim: +`convert.ts`, +`conversion-point-guard.test.ts`. 2. The draft was tested in a detached worktree before the claim, while T-P6-234 held the hub.
- Open: a claimed result, or a constant whose initialiser takes fewer parameters than its type and is passed on, is T-P6-262.
- Next: a call with no place for its arguments is refused, not modelled: `f(1, 2)` of an `f` that takes one list gives it a number.

### 2026-12-26T06:35Z · wf186-rev-T-P6-255 · review → done
- Verdict: approved (PROTOCOL §9.2, merge first). No defect found, no row added.
- Rebased onto main at 48038c8f4 (T-P6-247). One conflict, `fixtures/README.md` (append-only): both rows kept. Hub `packages/translate/src/expr.ts`: no conflict; `git range-diff` shows only the README context changed.
- Acceptance, on the rebased tree:
  - `npx vitest run packages/translate/test/claimed-rest-parameter.test.ts` → exit 0, 3 passed; with `packages/translate/src` of main: 3 failed of 3.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0.
  - `pnpm check` exits 0 → deferred to the sentinel (§9.2), not run.
- Mutations: 19 hand-applied before the rebase, 19 killed by the task's test: `sameCalls` always true; no marks of a library type; `sameType` without `rest`; `isMade` by start only; `passedTo` without its length check, without the half for no rest list, with a missing or an extra argument accepted, with a spread at a parameter, with the made arguments kept; the refusal off; `claimedFunction` off; `functionType` without `rest`; no functions of the module; the old text comparison in `heldNilLands`, `sameShape`, `classNarrowing`, `memberFieldReceiver` and the container passed as stored. The two survivors of the implementer were not run again.
- Probes (throwaway fixtures, Node against real Lean, about 100 functions): claims on callback parameters, destructured names, list elements, curried results, a loop condition, spreads inside a list, default and generic rest parameters: Node's value, or refused. No wrong value, no module Lean rejects. Claims with no function in them (records, reordered and excluded unions, recursive records) are emitted as on main.
- Changed for the better on the way: a constant whose initialiser takes fewer parameters than its type, called with all of them, gave a module Lean rejects on main; it is refused now (`TSL-E500`), so that call form of T-P6-262 is loud where it stands. A constant whose initialiser takes a rest list after a parameter (`(a, ...xs)` for `(...xs)`) was refused on main and is emitted now, with Node's value.
- `effect.ts#sameLean` without the marks: also not reached by a probe of mine. A rest function lands at a list function without a claim only where a list is an element of itself (`unknown`, a record of `length`, a recursive union), and the front-end refuses each of them inside an `Effect` (`TSL-E101`, `TSL-E305`, `TSL-E103`).
- Pre-merge gate, on the rebased tree: `heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4284 passed (record 566d46593d918ccd); the guards `tests/*guard*` and `packages/*/test/*guard*` → exit 0, 267 passed; the eight files the wave prompt lists → exit 0, 312 passed; the digest of the corpus report → exit 0; the 17 static steps → exit 3, the partial pass; `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `--touches-diff T-P6-255`, `gen-tsir-goldens.mjs --check`, `gen-loop-examples.mjs --check`, `drt-mutation.mjs --check-fresh` → exit 0 each. The check-steps `53`, `71-census-freshness`, `71-tsir-determinism`, `72`, `75`, `88` → exit 3, the partial pass, each ok. Main then moved by two plan commits only (da21f7883, b14d8f931): no suite run again.
- Deviations judged: `touches` were widened in the claim commit on main, as §6 asks. The draft tested before the claim changed nothing on main. Both accepted.
- Baseline-only: not measured (no full check). Flakes: none. Regenerated artifacts: unchanged (R4: nothing to regenerate).
