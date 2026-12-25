---
id: T-P6-169
title: "A local function that is never called, or that only throws, leaves a type open in Lean"
phase: P6
lane: translate
status: review
owner: wf157-impl-T-P6-169
claimed_at: 2026-12-25T02:18Z
size: S
priority: normal
depends_on: [T-P6-163]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/uncalled-local-function.test.ts"
  - "packages/translate/test/fixtures/uncalled-local-function/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-169 — a local function that no call fixes

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf155-impl-T-P6-163`.

## Goal
A local function that is never called, or whose body only throws, is emitted so that Lean accepts it.

## Why
Extracted and emitted with no refusal, rejected by Lean ("failed to synthesize instance of type class"). Loud, never a wrong value. The error type of the function's `JsResult`, and a parameter its value drops, are fixed only by a call:

```ts
export function dropped(v: number): number { const f: (n: number) => number = () => 1; return v }
export function unk(v: number): number { const f = (): unknown => undefined; return v }
```

A function that only throws names no result type either, and here a call does not always fix it ("don't know how to synthesize implicit argument `α`"):

```ts
export function thrower(v: number): number { const f = (): void => { throw new Error("x") }; if (v > 1) f(); return v }
export function thrown(v: number): number { const f = (n: number): number[] => { throw new Error("x") }; return v > 1 ? v : f(v).length }
```

T-P6-163 ascribes the declared type where the result holds only nils; here no nil is involved. `lambdaThrow` (row 18 of `packages/translate/test/backward-mode.test.ts` and `mutation-stmt-backward-emit.test.ts`) is such a function that its call fixes, and its text is pinned.

## Read first
- `holdsOnlyNils` and the `let` case of `emitStmt` in `packages/translate/src/stmt.ts` (T-P6-163)

## Instructions
1. Record the failures red through the real compiler.
2. Ascribe the declared type to a function local that nothing calls, and to one that only throws and whose calls do not fix its result. Any other local keeps its text.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/uncalled-local-function.test.ts` → exit 0: Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A result that holds only nils (T-P6-163).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T02:55Z · wf157-impl-T-P6-169 · in-progress → review
- Did: the `let` case of `emitStmt` (`packages/translate/src/stmt.ts`) also ascribes the declared type to a local function whose type no use fixes (`leavesFunctionOpen`). Two rules: a function that only throws (`onlyThrows`) unless every use of its result is one known to fix it (`usesFixResult`), and any other function value generic in its error type (`opensErrorType`) unless a call or a typed place takes it (`usesFixErrorType`). Copies (`const g = f`) are followed. New test, fixture (89 functions), provenance row, `SPAWNING_TESTS` entry.
- Red first: with the `stmt.ts` of main, Lean rejects each of the 49 functions that now carry a type, and none of the 40 `fixed…` controls, whose text is unchanged.
- Acceptance:
  - `npx vitest run packages/translate/test/uncalled-local-function.test.ts` → exit 0, 4 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: below
  - `pnpm check`: not run, deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-169`, `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`, `node scripts/drt-mutation.mjs --check-fresh` → exit 0 each; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint 11-dod-table 12-fixture-types 13-idiom-freeze 60-typecheck-packages 70-front-hygiene 82-lean-seam 83-builtin-ids 84-translate-imports 85-extract-callers 74-corpus-lean` → exit 0.
- Affected tests: `npx vitest run --maxWorkers=4` over the `stmt`, `expr`, `emit`, `backward`, local, nil, lambda, loop, `try`, callback, option, `model-run`, function, effect, record and oracle tests of `packages/translate/test`, `tests/vitest-projects.test.ts`, `tests/check-plan.test.ts`, `packages/tsir/test/walk-guard.test.ts` → exit 0, 52 files, 870 passed. Afterwards one fixture function was replaced (`throwsAndBoth`); the task's test, `nil-container-local.test.ts` and `vitest-projects.test.ts` ran again → exit 0, 15 passed.
- Tree: 399bb2bf8cd7fb66f07c6bd631394c1742fdc052 (commit 3135c74a9, base 685fdec93, before this entry).
- Baseline-only: yes for the runs above (no failure at all); no full check was run.
- Probes: 66 mutants of the new functions and the `let` case, all killed by `uncalled-local-function.test.ts` (`-t 'keeps its text|post-state'`). 13 survived the first fixture; the rows added for them kill them: `fixedThrowsVoidCase`, `fixedThrowsVoidHandler`, `fixedCalledBlockMember`, `uncalledInBlockClosure`, `throwsNilsCopied`, `throwsInnerDropped`, `throwsReassignedDropped`, `throwsReturnedInTry`, `throwsReturnedInTryCopied`, `fixedThrowsStringLess`, `fixedThrowsStringGreater`, `fixedConditionalThrows`, `fixedConditionalParameter`. The mutants ran before the rebase and before `throwsMemberFirst` became `throwsAndBoth`; the two that touch that rule ("every use" → "some use", the left operand of `&&`) ran again after both, killed. The mutant list is not committed.
- Also probed: about 130 throwaway functions through the real compiler, with this `stmt.ts` and main's: none that Lean accepted on main is rejected now.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Deviations: 1. "Any other local keeps its text" holds for the uses `usesFixResult` lists, not for every use Lean could infer from. A function that only throws and that Lean accepted without it also gets the ascription when its result goes to a built-in (`Math.abs(f(v))`), through `vs.map(f)`, into a tuple or an object, through a converting `return` (to `unknown` or a union), or out of a nested lambda; so does an uncalled lambda that calls a thrower. The meaning is the same; the choice is an ascription too many over a program Lean rejects. No corpus text changes. 2. A `let` of a `for` initialiser sees no use, so it is ascribed. 3. No package suite (§9.2, the reviewer's).
- Open: T-P6-177 filed: an array of functions that nothing calls, and a called function that drops an optional parameter, still leave a type open (loud, the same on main).
- Next: the reviewer runs `packages/translate` once (§9.2 rule 3).
