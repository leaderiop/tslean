---
id: T-BLT-37
title: "`x ?? d` with a left operand that is never nullish (`x: number`, `d: number`) emits `Logic.nullish x …`, which has no `Nullish JsNum` instance: Lean rejects it"
phase: BLT
lane: translate
status: in-progress
owner: wf39-impl-T-BLT-37
claimed_at: 2026-12-03T15:06:11Z
size: S
priority: normal
depends_on: [T-BLT-34, T-BLT-35, T-FLOW-31, T-FLOW-32, T-VAL-08, T-OUT-23, T-P5-10, T-P2-36, T-P6-08, T-P6-14, T-P0-36, T-P2-80, T-P2-81, T-P6-41]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/expr.test.ts"
  - "packages/translate/test/nested-option.test.ts"
  - "packages/translate/test/fixtures/nested-option/gaps/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.46]
fulfils: []
relates: [T-BLT-34]
---

# T-BLT-37 — `??` over a left operand that is never nullish

> **Filed 2026-11-29 under PROTOCOL §6 step 5** by the T-BLT-34 implementer (`[wf5-impl-T-BLT-34]`). Pre-existing on `main`; a loud Lean elaboration error, never a silent wrong value.

## Goal
`export function numNullish(x: number, d: number): number { return x ?? d }` translates to Lean that elaborates and agrees with Node (the value is `x`: a `number` is never `null`/`undefined`, so `d` is unreachable, ECMA-262 §13.13.2).

## Why
Reproduced on `main` @ 7dfebe90 (scratch fixture, `extractTypeValid` + `moduleText`, then `lean()`): the function extracts, the translation is `return (TsLean.Logic.nullish x (fun () => d))`, and Lean reports `error(lean.synthInstanceFailed): failed to synthesize instance of type class` (`Nullish JsNum ?α`: the only instances are `Option α` and `TslValue`). T-BLT-34 lowers the same shape when the right operand is an OPTION (`(a, x) => x ?? a` in a `reduce` callback, which was `TSL-E512`) to the left operand alone, but keeps a right operand at the left's type on today's emission because `packages/translate/test/expr.test.ts` ("emits ?? via TsLean.Logic.nullish with a thunk", outside T-BLT-34's `touches`) pins `Logic.nullish` on a hand-built `x ?? 5` with an untyped `l:x` of type `num`, a TSIR no front end records (it would not elaborate either).

## Findings addressed
- C03.46: closed.

## Decision
- The left operand is never nullish when its Lean value is no `Option` and its TSIR type is one `neverNullish` (`packages/translate/src/expr.ts`) accepts: the emission is the left operand; the right operand is not emitted (its bindings never run). This is the T-BLT-34 rule with the "option right operand" condition dropped.
- `expr.test.ts`'s pin is rewritten to a shape that does reach `Logic.nullish` (an option left operand), and a new row pins `x ?? 5` over a `number` `x` as `x`.

## Acceptance criteria
- [ ] a Node-vs-Lean row for `numNullish` (and a `string` / record left operand) passes through `lean()`; an option left operand keeps `Logic.nullish` byte-identical
- [ ] the five `gen-*.mjs --check` generators exit 0 (byte-identical) or each change is justified
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
