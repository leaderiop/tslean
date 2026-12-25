---
id: T-P6-183
title: "A function or a Date compared with undefined or null, and `-x` of a value that is no number, are emitted and rejected by Lean"
phase: P6
lane: translate
status: in-progress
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
- [ ] `npx vitest run packages/translate/test/never-nil-comparison.test.ts` → exit 0, each row run in Node and `#guard`ed on the emitted Lean, or refused with its code
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- The type a local function carries (T-P6-169, T-P6-177).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
