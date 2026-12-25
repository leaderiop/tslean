---
id: T-P6-177
title: "An array of functions that nothing calls, a dropped optional parameter, a returned function and a function called in and after a try leave a type open in Lean"
phase: P6
lane: translate
status: done
owner: wf161-impl-T-P6-177
claimed_at: 2026-12-25T04:03Z
size: S
priority: normal
depends_on: [T-P6-169]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/open-function-types.test.ts"
  - "packages/translate/test/fixtures/open-function-types/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-177 — function types that a container or an omitted argument leaves open

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf157-impl-T-P6-169`.

## Goal
The functions below are emitted so that Lean accepts them.

## Why
Extracted and emitted with no refusal, rejected by Lean ("don't know how to synthesize implicit argument"). Loud, never a wrong value. Measured on T-P6-169's branch, and the same on main before it:

```ts
export function arrayOfFns(v: number): number { const xs = [(n: number): number => n + 1]; return xs.length }
export function droppedOption(v: number): number { const f: (n?: number) => number = () => 1; return f() }
```

T-P6-169 ascribes a local whose own type is a function. In the first the function is an item of an array; in the second the call passes a bare `none`, which does not name the type of the parameter the value drops.

The review of T-P6-169 found four more, the same on main (added 2026-12-25 by `wf157-impl-T-P6-169`):

```ts
function pos(n: number): number { if (n < 1) throw new Error("p"); return n }
export function returnedFn(v: number): number { const f = (a: number) => (b: number): number => a + b; f(v); return v }
export function returnedThrower(v: number): number { const f = (a: number) => (b: number): number[] => { throw new Error("x") }; const g = f(v); return v > 1 ? v : g(v).length }
export function destructured(v: number): number { const [f] = [(n: number): number => n]; return v }
export function inAndAfterTry(v: number): number { let r = 0; const f = (n: number): number => n; try { r = 1; r = f(pos(v)) } catch { return r } return f(r) }
```

- `returnedFn`, `returnedThrower`: the call fixes the outer function, and nothing the one it returns.
- `destructured`: the array of functions again, read by a pattern.
- `inAndAfterTry` ("Type mismatch"): in a `try` that carries locals the block's error type is a pair, and the first call gives it to `f`, which the later call needs at the function's own error type. A `let` of Lean has one error type. An ascribed `f` is accepted (the block's lift carries its errors: `throwsIntoTry` of T-P6-169's fixture). A function called only inside such a `try` needs nothing.

The last review of T-P6-169 found one more, the same on main (added 2026-12-25 by `wf157-rev-T-P6-169`): a comparison with a nil is emitted as `false` or `true` without its operand, so a use inside that operand names no type, though `usesFixResult` counts it. Any result type that fixes the operator is affected:

```ts
export function notUnderNil(v: number): number { const f = (n: number): number => { throw new Error("x") }; return !f(v) === undefined ? 1 : 2 }
export function concatUnderNil(v: number): number { const f = (n: number): string => { throw new Error("x") }; return "a" + f(v) === null ? 1 : 2 }
```

An arithmetic or relational operand (`f(v) + 1 === undefined`, `f(v) < 3 === null`) is bound before the comparison and is accepted.

## Read first
- `leavesFunctionOpen`, `usesFixErrorType`, `usesFixResult` and `holdsOnlyNils` in `packages/translate/src/stmt.ts` (T-P6-163, T-P6-169)

## Instructions
1. Record the failures red through the real compiler (every function above), with a tuple and a nested array of functions, and with an argument that is a nil.
2. Ascribe the declared type to these locals. Any other local keeps its text.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/open-function-types.test.ts` → exit 0: Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- A local whose own type is a function that nothing calls or that only throws (T-P6-169).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T05:27Z · wf161-impl-T-P6-177 · in-progress → review
- Did (`packages/translate/src/stmt.ts`): `leavesFunctionOpen` judges every local whose type holds a function (`holdsFunction`: an array, a tuple, a map, an option, a function's result), not only a local that is one.
  - `opensErrorType` looks into arrays, tuples and library calls. `functionUses` replaces `usesFixErrorType`: it follows copies, items and results of calls, and tells a call from a landing at a typed place.
  - A parameter the value drops needs an argument that names its type (`namesDropped`). A thrower or a dropped parameter further inside needs a landing (`opensInside`).
  - A function used first in a carrying `try` and then at another error type is ascribed, and so is one used in such a `try` whose own text has the declared error type (`hasDeclaredError`: `const f = (n) => pos(n)`). The second was not in the task and fails the same way on main.
  - `usesFixResult` no longer counts an operand no text holds: under a comparison with a nil, and in a discarded value (`!f(v);`), found by a probe (`unboundIn`).
  - New test, fixture (148 functions, 44 of them `fixed…`), provenance row, `SPAWNING_TESTS` entry.
- Red first: with main's `stmt.ts`, Lean rejects 102 of the 104 functions that now carry a type (not `tupleDropsNil`, `tryInsideCaptures`) and one control, `fixedArrayAssigned`, because of its other local `g`. With this branch it rejects none.
- Acceptance:
  - `npx vitest run packages/translate/test/open-function-types.test.ts` → exit 0, 3 passed (ran with the affected tests below)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: below
  - `pnpm check`: not run, deferred to the sentinel (§9.2)
- Affected tests, on the rebased tree: `npx vitest run --maxWorkers=4` over the 60 files of `packages/translate/test` named after stmt, emit, local, nil, lambda, try, callback, open-function or option, with `tests/vitest-projects.test.ts` and `tests/check-plan.test.ts` → exit 0, 62 files, 1020 passed. Before the rebase: 121 files, the source guards included → exit 0, 2534 passed.
- Cheap gates, on the rebased tree: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-177`, `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`, `node scripts/drt-mutation.mjs --check-fresh` → exit 0 each; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint 11-dod-table 12-fixture-types 13-idiom-freeze 60-typecheck-packages 70-front-hygiene 82-lean-seam 83-builtin-ids 84-translate-imports 85-extract-callers 74-corpus-lean` → exit 0.
- Tree: 817436bcbb37448606a1c40184da484533e78ef0 (commit 87fb48353, base e53af5cb1, before this entry).
- Baseline-only: yes for the runs above (no failure at all); no full check was run.
- Probes (`-t "keeps its text|post-state|handed to"`, `TSL_LEAN_PROBE=skip`, this test and `uncalled-local-function.test.ts`): 130 mutants of the new and changed rules, 119 killed. The 11 survivors each got a row or had their code removed as dead; the 50 mutants of the rules changed after that ran again, 50 killed. They ran before the rebase. An earlier run of the list was killed from outside with a mutant possibly in place: `stmt.ts` was compared with a rebuild from git and the edits, identical, and the whole list was run again. The list is not committed.
- Also probed: about 800 throwaway functions through the real compiler, with this `stmt.ts` and main's: none that Lean accepts on main is rejected now.
- Regenerated artifacts: unchanged. Hubs: none held.
- Flakes: none.
- Deviations: 1. "Any other local keeps its text" holds for the uses `functionUses` follows. Some locals Lean accepted get a type too: a function that captures another local function or is captured by an uncalled one, used in a carrying `try`; an array read through `Map.get`; a tuple of several functions all called; an array with one item that throws; a returned function that only throws, called where its result is typed. The meaning is the same and no corpus text changes. 2. No package suite (§9.2, the reviewer's).
- Open: T-P6-190 filed (e53af5cb1): a function in an expression with no local (`[(n) => n].length`), and one handed on as an argument in a carrying `try`; no ascription of a local fixes them. `-f(v)` of an array and `f === undefined` are T-P6-183.
- Next: the reviewer runs `packages/translate` once (§9.2 rule 3).

### 2026-12-25T05:55Z · wf161-rev-T-P6-177 · review → in-progress (changes requested)
One finding, in the code (§9.2 rule 2: a code defect goes back, however small). Everything else below is approved.

- [x] `packages/translate/src/stmt.ts`, `namesDropped`: `Math.max(...values.map(…))` spreads an array into a call. `packages/tsir/test/spread-calls.test.ts` ("every call that still spreads an array is listed as bounded", T-CHK-16) fails on the branch and passes on main. Use `maxOf(values.map(…))` from `@ts-lean/tsir`. Tried and taken back out: that test, `open-function-types.test.ts` and `pnpm typecheck:packages` pass with it.

- Diff: inside touches (`--touches-diff` → exit 0), no tracker edit. Deviations 1 and 2 accepted: 156 own functions that are extracted (loops, nested `try`, closures, curried functions, maps, generics) through the real compiler with this `stmt.ts` and main's: none accepted on main is rejected now, and 36 rejected on main are accepted.
- Acceptance re-run: `npx vitest run packages/translate/test/open-function-types.test.ts` → exit 0, 3 passed; `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical.
- Mutations: 55 own mutants of the new rules, 53 killed. The two survivors got a row each (review commit), and both are killed now:
  - `returnedBy` of a block body returns nothing → `arrayMappedBlock`
  - `isPart` reads only the left of `??` → `fixedArrayNullishRight` (helper `chosen`)
- Rebased onto 6846dd2c2 (`fixtures/README.md`: both rows kept). Gate on that tree: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4016 passed, 271 files, record 0f00e1cb48b868e7; the source guards → exit 0, 259 passed; the static steps of §9.2 rule 3 → exit 3 (their pass); steps 74-corpus-lean and 75-lake-corpus → exit 0; `gen-loop-examples.mjs --check`, `drt-mutation.mjs --check-fresh`, `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs` → exit 0 each; the pin list of the wave → exit 1, 311 passed, 1 failed (the finding).
- Baseline-only: no. No full check (§9.2). Not merged.
- Added to T-P6-190 on main (6846dd2c2, 4afe36a15), not asked for here: a function the `try` itself carries, an option matched by `??` before its use, an array indexed in place there, and a text with the declared error type through its own parameter. All fail the same way on main.
- Next: the fix, the two tests above; then the next review rebases (main now has T-P6-187 in `expr.ts`) and repeats the pre-merge gate.

### 2026-12-25T05:58Z · wf161-impl-T-P6-177 · in-progress → review
- Did: the one finding. `namesDropped` in `packages/translate/src/stmt.ts` uses `maxOf(values.map(…))` from `@ts-lean/tsir` in place of `Math.max(...values.map(…))`; the two agree on every input, the empty list included. No other change.
- Acceptance, on this branch (base 6846dd2c2, not rebased):
  - `npx vitest run` over `packages/tsir/test/spread-calls.test.ts`, `packages/translate/test/open-function-types.test.ts`, `packages/translate/test/uncalled-local-function.test.ts` and the guards (`tests/*guard*.test.ts packages/*/test/*guard*.test.ts`) → exit 0, 16 files, 276 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm check`: not run, deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`, `node scripts/drt-mutation.mjs --check-fresh` → exit 0 each; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` with the ten static steps of §9.2 rule 3 → exit 0. `node scripts/check-plan.mjs` and `node scripts/check-plan.mjs --touches-diff T-P6-177` → exit 0 each, with this entry in place.
- Mutations (`TSL_LEAN_PROBE=skip`, the first three files above): the spread put back → `spread-calls.test.ts` "every call that still spreads an array is listed as bounded"; the result negated → `open-function-types.test.ts` "the local carries its declared type, …". 2 of 2 killed.
- Baseline-only: yes for the runs above (no failure); no full check and no package suite (§9.2).
- Regenerated artifacts: unchanged. Hubs: none held. Flakes: none. Deviations: none new.
- Next: the reviewer rebases onto main (T-P6-187 is in `expr.ts`) and repeats the pre-merge gate.

### 2026-12-25T06:08Z · wf161-rev-T-P6-177 · review → done (approved)
- Diff since the last review: the two lines of the finding. `maxOf` (`packages/tsir/src/bulk.ts`) gives what `Math.max(...items)` gives, `-Infinity` for none included. Inside touches, no tracker edit. No deviation is new; the rest was approved in the review above.
- Mutations of `namesDropped`, by hand (`TSL_LEAN_PROBE=skip`), 6 of 6 killed: the spread put back → `spread-calls.test.ts` "every call that still spreads an array is listed as bounded"; the result negated, `<=` for `<`, `false` for `i < taken`, the parameters of the value not read, a callback taken for no call → `open-function-types.test.ts` "the local carries its declared type, …".
- Pre-merge gate (§9.2 rule 3). First rebase, onto 4c72ef16d (T-P6-187 in): `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4019 passed, 272 files, record cdf88c00c82abeff.
- `main` moved during the suite (T-P6-180: `model-run.ts`, the reference run of constants, which does not read `stmt.ts`). Rebased again, onto d97cb97a0, tree 68bcf3a61872bc7addb563b52fbcbc3a3431ae08; the whole suite was not repeated. On that tree:
  - `npx vitest run` over `open-function-types`, `uncalled-local-function`, `claimed-nil-constant` and `narrowed-constant` → exit 0, 13 passed (the first two are the task's acceptance and its neighbour, the others the constants of T-P6-180)
  - the source guards → exit 0, 259 passed (T-P6-180's `conversion-point-guard.test.ts` included); the pin list of the wave → exit 0, 312 passed, 8 files
  - the ten static steps → exit 3 (their pass); steps 74-corpus-lean and 75-lake-corpus → exit 0
  - `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `gen-loop-examples.mjs --check`, `drt-mutation.mjs --check-fresh`, `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-177` → exit 0 each
- Rebase conflicts: `fixtures/README.md` (twice) and the `SPAWNING_TESTS` list of `vitest.config.ts` (once), both append-only: every entry kept. R4: no regenerated artifact listed. Hubs: none held.
- Baseline-only: yes (no failure in any run above). `pnpm check`: not run, deferred to the sentinel (§9.2). Flakes: none.
