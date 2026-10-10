---
id: T-OUT-15
title: "A module constant whose initialiser calls a module function (`export const CALLED: number = dbl(21)`) is refused TSL-E502 as \"fallible\" although the call is total and pure"
phase: OUT
lane: translate
status: in-progress
owner: impl-out15
claimed_at: 2026-10-10T18:39Z
size: S
priority: normal
depends_on: [T-OUT-13, T-FLOW-18]
human_gate: null
touches:
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/fixtures/constant-calls-function/**"
  - "packages/translate/test/constant-names-function.test.ts"
  - "packages/translate/test/fixtures/constant-names-function/input.ts"
  - "vitest.config.ts"
  - "packages/translate/test/fixtures/cross-module-ref/a.ts"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-228
decision: [D-05]
findings: [C10.12]
fulfils: []
relates: [T-OUT-13, T-OUT-01]
---

# T-OUT-15 — A constant that calls a module function

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-OUT-13 implementation (`[impl-out13]`), found while probing the constant forms of C10.10. Pre-existing on `main`; a located refusal (coverage), not an ill-typed emission.

## Goal
A module constant whose initialiser CALLS a module function (`export const CALLED: number = dbl(21)`, `export const APPLIED: number = apply(inc, 41)`) elaborates under `lake env lean` and agrees with Node, or its refusal says why the call cannot be a constant.

## Why
- `emitConstant` (`funs.ts`) emits the initialiser as a pure term and refuses any binding: every function call is `JsResult ε _`, so a constant that calls a function is `TSL-E502` "has a fallible initialiser (not a pure term)" and every declaration that reads it is `TSL-E507`. In JavaScript the constant is evaluated once at module load; a total pure function (no `throws`, no external effect) gives a value the Lean `def` could hold (`(f …).run`-free: `JsResult` of a generic `ε := Empty` function is decided by `match … with | .ok v => v`), and a thrower makes the module fail to load in JavaScript.
- T-OUT-13 (C10.10) orders constants after the functions they name; a constant that CALLS a function is placed after it as well and stays refused. Reproduced with `constant-names-function/input.ts#CALLED` (`TSL-E502`, asserted by `constant-names-function.test.ts`).

## Findings addressed
- **C10.12**: closed by Deliverables.

## Decision
- **D-05:** the choice is the implementer's, recorded in the handoff: (a) a call of a non-throwing, non-external module function in a constant initialiser is evaluated to a value in the `def` (a `match` on `.ok`), or (b) the refusal is kept and its detail names the call.

## Read first
- `packages/translate/src/funs.ts#emitConstant`; `packages/translate/test/constant-names-function.test.ts` (the CALLED row); `packages/translate/src/refusal.ts` (`TSL-E502`).

## Deliverables
1. The chosen fix in `funs.ts`.
2. `constant-calls-function.test.ts` + fixtures (Node vs real Lean): a constant calling a function, calling one with a function argument, a chain through another constant, a thrower (refused or agreeing), and the control that a constant with a pure initialiser is unchanged.

## Instructions
1. Reproduce with `lean`. 2. Test first, then the fix; `pnpm exec vitest run packages/translate`; the five `scripts/gen-*.mjs --check`, `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `constant-calls-function.test.ts`. **Kept:** `constant-names-function.test.ts` (its CALLED row is updated if the refusal goes away).

## Acceptance criteria
- [ ] The shapes elaborate and agree with Node (or are refused with a detail naming the call) — `pnpm exec vitest run packages/translate/test/constant-calls-function.test.ts`.
- [ ] Mutation proof, KILLED/SURVIVED, at least 10.
- [ ] Corpus and TSIR goldens byte-identical or each change justified; DRT `pr` 0 divergences.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- A constant evaluated at module load may throw in JavaScript: it must not become a total Lean value.

## Out of scope
- The order of constants and functions (T-OUT-13).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
