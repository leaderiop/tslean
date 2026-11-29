---
id: T-CHK-42
title: "Calling a function-typed record field directly (`h.run(n)`, `BOX.run(n)`) is refused TSL-E213 (callee does not resolve) although `const run = h.run; run(n)` extracts"
phase: CHK
lane: front
status: in-progress
owner: wf6-impl-T-CHK-42
claimed_at: 2026-11-29T22:38:48Z
size: S
priority: normal
depends_on: [T-CHK-41, T-FLOW-23, T-BLT-24, T-BLT-31, T-BLT-36]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/field-callee.test.ts"
  - "packages/front/test/fixtures/field-callee/**"
  - "packages/front/test/internal-error-sweep.test.ts"
  - "packages/front/test/optional-call-lowering.test.ts"
  - "packages/front/test/scope.test.ts"
  - "packages/front/test/fixtures/expr/input.ts"
  - "packages/translate/test/callee-option-unwrap.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.45]
fulfils: []
relates: [T-OUT-11, T-OUT-13]
---

# T-CHK-42 — A function-typed record field as a callee

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-OUT-13 implementation (`[impl-out13]`). Pre-existing on `main`; a located refusal (coverage), not a miscompile.

## Goal
A call whose callee is a property access that reads a function-typed record field (`h.run(n)`, `BOX.run(n)`, `o.f.g(n)`) is lowered as the call of the field's value, or refused with a code that says the callee is a function-typed field.

## Why
- `lower/expr.ts` (`callee does not resolve to a local or a collected declaration`, TSL-E213) refuses `export const f = (h: Holder, n: number): number => h.run(n)` for `type Holder = { readonly k: number; readonly run: (n: number) => number }`, while `const run = h.run; return run(n)` extracts and translates (T-OUT-11 pins the translator side for every such read). The two are the same program; the refusal is a front gap that hides the T-OUT-11 shapes behind a local. The code (`TSL-E213`, "unresolved identifier") also misdescribes it.
- Reproduced on `main` @ the T-OUT-13 branch (`extractProgram` outcome `refused`, `TSL-E213`) while writing `constant-names-function.test.ts` (`useBox`).

## Findings addressed
- **C09.45**: closed by Deliverables.

## Decision
- **D-09:** lowering reads through the checker adapter; a callee that is a property access is classified by its type (function-typed field) instead of resolving to a declaration.

## Read first
- `packages/front/src/lower/expr.ts` (the callee cascade near `refuseExpr(ctx, "TSL-E213", callee, …)`), `packages/translate/test/record-fn-field-error-type.test.ts`.

## Deliverables
1. The lowering of a field-callee call (or a located, accurate refusal), in `lower/expr.ts`.
2. `field-callee.test.ts` + fixtures: `h.run(n)`, `h.a.run(n)`, an optional field (`h.run?.(n)`), a field read from an array element, and the control that the local form is unchanged; a translate-and-Lean row for each lowered form.

## Instructions
1. Reproduce. 2. Test first, then the fix; `pnpm exec vitest run packages/front packages/translate`; `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `field-callee.test.ts`.

## Acceptance criteria
- [ ] Each form lowers and agrees with Node under real Lean, or is refused with an accurate code — `pnpm exec vitest run packages/front/test/field-callee.test.ts`.
- [ ] Mutation proof, KILLED/SURVIVED, at least 10.
- [ ] Goldens and corpus byte-identical or each change justified.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Out of scope
- The error type of a function that reads a field (T-OUT-11).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
