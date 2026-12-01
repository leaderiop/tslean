---
id: T-P0-71
title: "A function declaration's (and a method's) `this` parameter is lowered as a real parameter: drop it, as T-P0-66 does for function expressions"
phase: P0
lane: front
status: in-progress
owner: wf23-impl-T-P0-71
claimed_at: 2026-12-01T13:56:39Z
size: S
priority: normal
depends_on: [T-P0-66]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/this-parameter-declaration.test.ts"
  - "packages/front/test/fixtures/this-parameter-declaration/**"
kpis: [TSL-M2]
adrs: []
evidence: []
ccr: null
---

# T-P0-71 — `this` parameters of function declarations and methods

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** wf17-impl-T-P0-66 (2026-12-01), probing the declaration form while fixing the lambda form.

## Goal

`export function declThis(this: void, x: number): number { return x + 1 }` is extracted (status `extracted`) with TSIR params `["this", "x"]`, while every call site (`declThis(n)`) passes one argument and the checker's signature excludes the `this` pseudo-parameter. A `this` parameter is a type annotation only (JS never passes it). Drop it from the lowered params, as T-P0-66 did for function expressions in `lowerLambda` (`packages/front/src/lower/expr.ts`), and keep a body that reads `this` refused (TSL-E211).

## Read first
- `.plan/phases/P0-front-end/tasks/T-P0-66-this-parameter-lowering.md` (the lambda fix, its test and its Lean probe)
- `packages/front/src/lower/module.ts` (where a declaration's and a method's params are lowered)

## Instructions
1. A front test first: a declaration and a class method with a `this` parameter; assert the lowered params omit `this`, a caller stays extracted, and a body that reads `this` is refused (TSL-E211, located).
2. Drop a parameter named `this` (a reserved word: only the this-parameter) where declaration and method params are lowered.
3. Show the emitted Lean of the declaration and a caller elaborates and agrees with Node on a few rows (the T-P0-66 handoff has the probe shape).

## Acceptance criteria
- [ ] a declaration (and a method, if methods lower params on the same path) with a `this` parameter lowers without it; its emitted Lean and a caller's elaborate and agree with Node on a few rows
- [ ] a front test that fails before the change
- [ ] `pnpm check` exits 0 (reviewer, §9 step 5)

## Out of scope
- function expressions (T-P0-66)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · wf17-impl-T-P0-66 · created
- Probe (T-P0-66 worktree, `extractProgram` on a one-file project): `declThis` → `extracted`, params `["this","x"]`; `callsIt` (calls `declThis(n)`) → `extracted`. Pre-existing; outside T-P0-66's touches.
