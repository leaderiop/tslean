---
id: T-P6-93
title: "An overload implementation with a defaulted or destructuring parameter, or no result annotation, is lowered: `format` and `parse` of tempo"
phase: P6
lane: front
status: in-progress
owner: wf136-impl-T-P6-93
claimed_at: 2026-12-23T05:05Z
size: S
priority: normal
depends_on: [T-P6-85, T-P6-86, T-P6-81, T-P6-87, T-P6-90]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/default-params.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/adapters/async.ts"
  - "packages/front/test/overload-implementations.test.ts"
  - "packages/front/test/fixtures/overload-implementations/**"
  - "packages/translate/test/overload-implementations.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - ".reports/tsl/census/generality/**"
  - "packages/front/test/overloaded-functions.test.ts"
  - "packages/front/test/fixtures/overloaded-functions/refused/input.ts"
  - "packages/front/test/tsapi.test.ts"
  - "packages/front/test/overloaded-declaration.test.ts"
  - "packages/front/test/lower-panic.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-369
---

# T-P6-93 — overload implementations read from their own signature

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf132-impl-T-P6-85`. T-P6-85 could not edit `default-params.ts` (held by T-P6-86), spec 005 (T-P6-87) or spec 016 (T-P6-81).

## Goal
The implementation of a module-level overload set may have parameters with default values or binding patterns and an inferred result, as any other function may.

## Why
T-P6-85 lowers an overload set from its implementation but refuses these three forms, `TSL-E230`: `lowerDefaultParameter`, `lowerPatternParameter` and `returnTypeAt` read the function's one call signature, and for an overloaded function the checker answers the overloads' (with ONE overload it would silently be the overload's parameter type). `format` and `parse` of tempo are refused for it (they have other refusals too).

## Read first
- `packages/front/src/lower/module.ts` (`overloadGap`), `packages/front/src/lower/default-params.ts`, `packages/front/src/tsapi.ts`

## Instructions
1. The compiler API has `getSignatureFromDeclaration`: give the adapter a query for the signature a function declaration itself writes, and read the three from it.
2. `overloadGap` then compares the overloads with that signature; an overload may omit a defaulted parameter.
3. State the rule of T-P6-85 where functions are specified (EL-COMP-005) and in the `FunctionDeclaration` row of EL-COMP-016.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/overload-implementations.test.ts packages/translate/test/overload-implementations.test.ts packages/front/test/overloaded-functions.test.ts` → exit 0: the shapes of `format` and `parse`, one overload whose parameter type is not the implementation's, an inferred result an overload does not honour (refused), Node-vs-Lean rows
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Rest parameters, generic sets, overloaded methods.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
