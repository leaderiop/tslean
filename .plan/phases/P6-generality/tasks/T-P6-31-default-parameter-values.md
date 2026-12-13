---
id: T-P6-31
title: "Default parameter values (`function f(x: T = e)`) lower to an optional parameter whose `undefined` is replaced by `e`, evaluated at call time, instead of TSL-E230"
phase: P6
lane: front
status: in-progress
owner: wf54-impl-T-P6-31
claimed_at: 2026-12-13T08:12:37Z
size: M
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/lower/**"
  - "packages/front/test/default-parameter-values.test.ts"
  - "packages/front/test/fixtures/default-parameter-values/**"
  - "packages/front/test/lower-module.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/translate/src/**"
  - "packages/translate/test/default-parameter-values.test.ts"
  - "packages/translate/test/fixtures/default-parameter-values/**"
  - "packages/translate/test/omitted-optional-argument.test.ts"
  - "packages/front/src/types.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/null-undef.test.ts"
  - "packages/front/test/rest-params.test.ts"
  - "packages/front/test/numeric-literal-range.test.ts"
  - "packages/front/test/fixtures/numeric-literal-range/input.ts"
  - "packages/translate/test/null-undef.test.ts"
  - "packages/translate/test/mutation-stmt-pure.test.ts"
  - ".reports/tsl/census/qadi.json"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-307
---

# T-P6-31 — Default parameter values

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** wf17-plan-H14 (H-14 plan change 11), from the panel's extraction of the D-13 candidates: `TSL-E230` *parameter `<name>` has a default value* is @formkit/tempo's most frequent refusal (34 declarations) and blocks @std/semver's core (`checkIdentifier`, `compareIdentifier` in `_shared.ts` take `v1: ReadonlyArray<string | number> = []`). T-P6-19 left parameter defaults out of scope.
> **Unblocks:** [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

A parameter with a default value is lowered as an optional parameter of type `T | undefined` at the call boundary, and its body binding is `arg === undefined ? e : arg`, with `e` evaluated at call time (each call, after the preceding parameters are bound, ECMA-262 §10.2.11), so later defaults may read earlier parameters.

## Why

Default values are ordinary TypeScript. The census refuses the whole declaration (`TSL-E230`), so the functions that the pre-registered @std/semver properties are about (D-13 §6) cannot extract.

## Read first

- `packages/front/src/lower/` (the parameter lowering and the `TSL-E230` site; the T-CHK-25 rest-parameter work for the pattern), spec 008 row `TSL-E230`
- T-P0-37 (the `null`/`undefined` rules: only `undefined` triggers a default, `null` does not)

## Deliverables

- the lowering for declarations, lambdas and methods already extracted; tests including a Node agreement test (`f()`, `f(undefined)`, `f(null)`, a default reading an earlier parameter, a default with a side effect evaluated per call); the narrowed spec 008 row; the regenerated census

## Instructions

1. A default whose expression is refused keeps the declaration refused, with that expression's own code and span.
2. A call site that omits the argument passes `undefined` explicitly in TSIR, so the translator needs no new calling convention (state in the handoff if one was needed).
3. Destructuring parameters with defaults stay out of scope (T-P6-19 owns patterns).

## Acceptance criteria

- [ ] the Node agreement test passes, and `null` does not trigger the default — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the moved declarations per library
- [ ] if spec 008 changes: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim (PROTOCOL §8)
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- The default is evaluated per call, never once at definition (`= []` is a fresh array each call: ownership must treat it as owned by the callee).
- Under `exactOptionalPropertyTypes` off, nothing about parameters changes; clause (e) concerns properties, not parameters.

## Out of scope

- Type-parameter defaults (T-CHK-14), destructuring parameters (T-P6-19)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/default-parameter-values.test.ts`, `packages/front/test/fixtures/default-parameter-values/**`, `packages/front/test/lower-module.test.ts`, `packages/front/test/lower-expr.test.ts`; `packages/translate/test/**` → `packages/translate/test/default-parameter-values.test.ts`, `packages/translate/test/fixtures/default-parameter-values/**`, `packages/translate/test/omitted-optional-argument.test.ts`
