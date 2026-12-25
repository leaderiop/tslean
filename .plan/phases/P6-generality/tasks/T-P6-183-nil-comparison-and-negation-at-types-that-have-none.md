---
id: T-P6-183
title: "A function or a Date compared with undefined or null, and `-x` of a value that is no number, are emitted and rejected by Lean"
phase: P6
lane: translate
status: review
owner: wf167-impl-T-P6-183
claimed_at: 2026-12-25T09:53Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/test/never-nil-comparison.test.ts"
  - "packages/translate/test/fixtures/never-nil-comparison/**"
  - "fixtures/README.md"
  - "packages/translate/test/fixtures/uncalled-local-function/input.ts"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-396
---

# T-P6-183 — a nil comparison and a negation at types that have none

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf157-rev-T-P6-169`.

## Goal
Each function below is emitted so that Lean accepts it, or refused with a code.

## Why
Extracted and emitted with no refusal, rejected by Lean. Loud, never a wrong value. Measured on T-P6-169's branch, and the same on main before it:

```ts
export function fnParam(h: (n: number) => number): number { return h === undefined ? 1 : 2 }                  // `h == ()`: type mismatch
export function fnLocal(v: number): number { const f = (n: number): number => n; return f !== undefined ? 1 : 2 }
export function dateParam(d: Date): number { return d === undefined ? 1 : 2 }                                  // `d == ()`: type mismatch
export function negArr(xs: number[]): number { return -xs }                                                    // `TsLean.JsNum.neg xs`
export function negBool(b: boolean): number { return -b }
```

- The nil comparison: the `eq` case of `emitExpr` decides an array, a number or a record statically (`neverNullish`), but not a function or a `Date`.
- The negation: TypeScript accepts unary minus on any operand (ECMA-262 §13.5.5, ToNumeric). A record, a map, a set, a string literal type and a function behave the same. T-P6-30 did the unary plus.

A local function that only throws hid both (`-f(v)`, `f(v) === undefined`): Lean gave its result the type the use asked for. Since T-P6-169 it has its declared type, and these fail like any other operand.

## Read first
- `case "eq"` of `emitExpr` and `neverNullish` in `packages/translate/src/expr.ts`; the `MinusToken` case of the prefix operators in `packages/front/src/lower/expr.ts`; T-P6-30

## Instructions
1. Record the failures red through the real compiler, with `null` beside `undefined`, `!==` beside `===`, and the nil on either side.
2. Decide the comparison statically, the bindings of the operand kept. Convert the operand of a negation where the unary plus has a conversion, and refuse it elsewhere.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/never-nil-comparison.test.ts` → exit 0, each row run in Node and `#guard`ed on the emitted Lean, or refused with its code
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- The type a local function carries (T-P6-169, T-P6-177).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T10:11Z · wf167-impl-T-P6-183 · in-progress → review
- Did:
  - Comparison (`neverNullish`, `packages/translate/src/expr.ts`): a function, a `Date`, a `RegExp`, an error value and any `lib` type (`{}`) are never a nil, so `===` / `!==` with one is decided and the bindings of the operand are kept (`adder(-1) === undefined` still throws). The same function decides `a ?? b`: `d ?? e` on `Date`s was rejected by Lean too (the function form and the error value were not measured before the fix). `unknown` stays tested.
  - Negation (`lowerPrefixUnary`, `packages/front/src/lower/expr.ts`): `lowerUnaryPlus` became `lowerToNumber(…, sign)`, shared by both signs (a private helper with one other caller, neither exported nor dispatching: §8.1 rule 2). `-x` of a string, a boolean or a string enum negates that `Number` form; any other operand that is no number is `TSL-E214`. A number and a `Date` are lowered as before; a union of primitive members stays `TSL-E212`.
  - Red before the fix, in the real compiler: every row of the task and its `null` / `!==` / nil-first forms, `RegExp`, `{}`, `d ?? e`; and `-` of an array, a tuple, a record, a map, a set, a function, a `RegExp`, a bigint, a string, a boolean, an enum and a literal.
- Decision to review: `-b` on a bigint is refused, as is arithmetic on bigints (`TSL-E212`). Lean rejected it (`JsNum.neg` of an `Int`), except where the operand is a call of a function that only throws. T-P6-169's fixture had that one row, `fixedThrowsNegatedBigint`: removed (touches amended on main).
- Acceptance:
  - `npx vitest run packages/translate/test/never-nil-comparison.test.ts` → exit 0, 5 passed (every exported function has a row; `noUncheckedIndexedAccess` off covered by `unchecked.ts`)
  - `gen-tsir-goldens.mjs --check` → exit 0, 53 identical; `gen-corpus-lean.mjs --check` → exit 0, 158 identical; `gen-loop-examples.mjs --check` → exit 0
  - `pnpm check`: deferred to the sentinel (§9.2)
- Mutations → killing test (`never-nil-comparison` unless named): `fn`, `lib`, `Date`, `RegExp`, error value each removed → "every row of input.ts"; every `opaque` type never a nil → `unknown-element-nil-test.test.ts`; negation of the unconverted operand → "every row of input.ts"; `sign` "+" for "-", bigint not refused, `TSL-E212` guard dropped → "each is refused at the `-`". Survivor, equivalent: the early return on a refused operand replaced by the operand; `refuseExpr` has recorded the diagnostic, so the declaration is refused either way.
- Gates: `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0; `--touches-diff T-P6-183` 0; `check-registries`, `check-links`, `check-ccr` 0; steps 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75 → exit 0; the static steps of §9.2 rule 3 → exit 3 (its pass); 40 affected test files of front and translate (`mutation-expr-s*` included) and `tests/vitest-projects.test.ts`: 4 failures on the first run, all explained (the bigint row above, 3 tests; the new test not yet in `SPAWNING_TESTS`), and both files green after the fix; the guard tests and the task's tests on the rebased tree → exit 0.
- hub `packages/front/src/lower/expr.ts`: clean with T-P6-178 (`git merge-tree`; only the append-only `spec/README.md` and `008` cells conflict). hub `packages/translate/src/expr.ts`: no co-holder.
- baseline-only: not run (§9.2). Whole package suites: the reviewer's.
- Open: none.
