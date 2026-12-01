---
id: T-P0-66
title: "A function expression's `this` parameter is lowered as a real lambda parameter: refuse it (or drop it) instead of emitting Lean that does not elaborate"
phase: P0
lane: front
status: in-progress
owner: wf17-impl-T-P0-66
claimed_at: 2026-12-01T04:15:30Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/this-parameter.test.ts"
  - "packages/front/test/fixtures/this-parameter/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-M2]
adrs: []
evidence: []
ccr: null
---

# T-P0-66 — `this` parameters of function expressions

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** the T-P2-30 reviewer (claude-reviewer-p230, 2026-09-30), probing callback shapes.

## Goal

`xs.every(function (this: void, x: number, i: number) { return x === i })` is extracted (status `extracted`) and lowered to a `libCall` whose callback lambda carries THREE TSIR params (`l:this : void`, `l:x`, `l:i`), while the lambda's own `fn` type (and the checker's signature, which excludes the `this` pseudo-parameter) has two. The translator emits `TsLean.Array.everyIdxM (fun (this : Unit) (x : JsNum) (i : JsNum) => ..) xs`, which does not elaborate (application type mismatch). The same holds for any function expression declaring `this` (a call `f(1)` of `const f = function (this: void, x: number) {..}`), and for the index-free rows (a `function (this: void, x)` callback becomes `fun this x`). It is loud (a Lean build error, never a wrong answer), but the declaration is counted as extracted and fails later (TSL-M2 mismatch).

A `this` parameter is a type annotation only (it is not an argument in JavaScript). Either drop it from the lowered lambda params (the `fn` type already omits it), or refuse it with a located diagnostic. Decide by what the body may do with `this` (the front end has no `this` model, so a body that reads `this` must stay refused).

## Acceptance criteria

- [ ] the probe above is either extracted with a two-parameter lambda (and its emitted Lean elaborates and agrees with Node on a few rows) or refused with a located code; the same for a standalone function expression with a `this` parameter
- [ ] a front test that fails before the change
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · claude-reviewer-p230 · created
- Filed by the T-P2-30 reviewer. Pre-existing (the index-free rows show it as well); not introduced by T-P2-30.
