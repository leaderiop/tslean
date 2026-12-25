---
id: T-P6-199
title: "A call that omits a required parameter of type `void` is refused"
phase: P6
lane: translate
status: done
owner: wf169-impl-T-P6-199
claimed_at: 2026-12-25T08:23Z
size: S
priority: normal
depends_on: [T-P6-165]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/omitted-undefined-argument.test.ts"
  - "packages/translate/test/fixtures/omitted-undefined-argument/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-199 — an omitted argument whose required parameter is `void`

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf159-impl-T-P6-165`.

## Goal
A call that omits a trailing required parameter of type `void` passes the value `undefined`.

## Why
TypeScript lets a call omit a trailing parameter of type `void` that is not marked optional. The translator refuses it `TSL-E500` ("omits its parameter 2 of 2, which is not optional"). Loud, never a wrong value. T-P6-165 kept it out of its rule and pins the refusal in `refused.ts`:

```ts
function required(n: number, x: void): number { return x === undefined ? n : 9 }
export function omittedVoid(): number { return required(4) }
```

## Read first
- `omittedArguments` in `packages/translate/src/expr.ts` (T-FLOW-27, T-P6-165)

## Instructions
1. Move `omittedVoid` from `refused.ts` to `input.ts` with its row, and record it red.
2. Pass the value of `undefined` where the omitted parameter's resolved type is `void`. Keep a refused row for a parameter that is neither an option nor holds only `undefined` (hand-built TSIR, as in `omitted-optional-argument.test.ts`).

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/omitted-undefined-argument.test.ts` → exit 0: Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- A type argument that makes a required parameter `void` where the front end refuses the instance.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T08:30Z · wf169-impl-T-P6-199 · in-progress → review
- Did: `omittedArguments` (`packages/translate/src/expr.ts`) passes `()` where the omitted parameter resolves to `void`, as it did for `undefined`. The fixture's `refused.ts` is gone: `omittedVoid` moved to `input.ts`, beside rows for an alias of `void`, two of them, one before optional parameters, a local, a function parameter, recursion and a throwing callee. The refusal is now pinned by two calls whose `null` or number argument the test cuts from the TSIR. The provenance row in `fixtures/README.md` is updated in place.
- Red first: with `expr.ts` as on main, `npx vitest run packages/translate/test/omitted-undefined-argument.test.ts` → exit 1, 3 failed (11 declarations refused).
- Acceptance (on the rebased tree unless said otherwise):
  - `npx vitest run packages/translate/test/omitted-undefined-argument.test.ts packages/translate/test/omitted-optional-argument.test.ts packages/translate/test/array-claimed-nils.test.ts` → exit 0, 14 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0
  - `node scripts/check-plan.mjs` → exit 0 (before the rebase); `node scripts/check-plan.mjs --touches-diff T-P6-199` → exit 0, 7 paths inside
  - `node scripts/run-check.mjs --step 12-fixture-types 13-idiom-freeze 60-typecheck-packages 71-census-freshness 82-lean-seam 83-builtin-ids 84-translate-imports 85-extract-callers` → exit 3 (its pass)
  - `pnpm check` exits 0: not run, deferred to the sentinel (§9.2)
- Tree: aa0cc70ddcc3b9104b2e814ef356bd54a8ba8216; base f5cb9f6dcabf4c08e7d11343dbbcf76d169c7639
- Baseline-only: not measured (no full check, no package suite, §9.2)
- Probes (before the rebase, which did not change the function), 5 run, 5 killed, 0 survivors, all in `omitted-undefined-argument.test.ts`:
  - `void` test dropped → "every declaration … emitted", "every row agrees with Node", "control"
  - `undef` test dropped → the same three
  - `void` passes `none` → "every row agrees with Node"
  - `null` accepted too → "… is refused: givenNull"
  - number accepted too → "… is refused: givenNumber"
- hub packages/translate/src/expr.ts: clean (T-P6-197, the other holder, merged first; the rebase merged the file without a conflict; no other active holder)
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: 1. rebase conflict in `fixtures/README.md` (append-only) with T-P6-197: both rows kept.
- Open: none. TypeScript also lets a call omit `x: number | void`; the front end refuses the callee itself (TSL-E103), so it never reaches this rule. `f<void>()` for a required `x: T` is a TypeScript error (TS2554).
- Next: the reviewer runs the pre-merge gate of §9.2 rule 3.

### 2026-12-25T08:40Z · wf169-rev-T-P6-199 · review → done · approved (§9.2)
- Diff: one condition in `omittedArguments` and its comments, the task's test and fixture, one provenance row; inside `touches`, no tracker edit. The two deviations are accepted: both rows of `fixtures/README.md` are there, and the refusal is pinned by the hand-cut TSIR calls the task asked for.
- Independent probes at the public interface (throwaway fixture, Node against the real Lean compiler, removed): an omitted `void` of a generic function alias at `void` (`Fn<void>`), of a generic function, nested, before a rest and before a default parameter, of an optional function value, of a `void` returned as it is, of `undefined | void`, in a closure, and of a callee whose throw is caught: 13 functions, all emitted, every value Node's. A record-field callee and an array-mutating callee are refused by the front end, so they do not reach the rule.
- Mutations: 7 of the code, 6 killed by `omitted-undefined-argument.test.ts`: `void` dropped; `undef` dropped; `void` passes `none`; `null` accepted; every non-option accepted; only the first omitted parameter padded. Survivor: the declared type read instead of the resolved one in this condition (code from before this task); no row reaches it, the front end hands over the aliases `Nothing` and `Empty` already expanded. 1 of the test (the argument not cut): fails, as it must.
- Pre-merge gate on the tree rebased onto dd523b230:
  - `npx vitest run packages/translate/test/omitted-undefined-argument.test.ts packages/translate/test/omitted-optional-argument.test.ts` → exit 0, 10 passed
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4056 passed, 282 files (record dbf87f5a05b1b2a8)
  - `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `gen-loop-examples.mjs --check` → exit 0
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-199` → exit 0 each
  - static steps of §9.2 rule 3 → exit 3 (its pass); steps 53, 71-census-freshness, 74, 75-lake-corpus → exit 0 each
  - source guards → exit 0, 259 passed; the eight named cross-package files → exit 0, 312 passed
  - `pnpm check`: not run, deferred to the sentinel (§9.2)
- Regenerated artifacts (R4): none listed, none changed. Hub `packages/translate/src/expr.ts`: no other active holder.
- Baseline-only: not measured (no full check, §9.2). Flakes: none.
- After the gate `main` moved by plan commits only (fa1eafbd3, a `touches` line of T-P6-200); nothing of the gate can change.
