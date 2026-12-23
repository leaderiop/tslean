---
id: T-P6-98
title: "A function type written alike in each signature of an overload set is one type: `format` of tempo"
phase: P6
lane: front
status: review
owner: wf136-impl-T-P6-98
claimed_at: 2026-12-23T15:47Z
size: S
priority: normal
depends_on: [T-P6-93]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/overload-function-types.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/overloaded-functions.test.ts"
  - "packages/front/test/fixtures/overloaded-functions/refused/input.ts"
  - ".reports/tsl/census/generality/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-375
---

# T-P6-98 — function types written in each signature

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf134-impl-T-P6-93`.

## Goal
An overload set whose signatures each write the same function type (`partFilter?: (part: Part) => boolean`) is not refused for it.

## Why
`overloadGap` compares types by the checker's identity, and a type literal is a new type wherever it is written. Since T-P6-93 that is the refusal of tempo's `format` (`TSL-E230`, "written alike but two types to the checker"); the source is upstream's, so naming the type is no option there. Its next refusal is `TSL-E103` (`DateInput | FormatOptions` is not discriminated), so this task alone does not extract it.

## Read first
- `packages/front/src/lower/module.ts` (`overloadGap`, `foreignArguments`), the handoffs of T-P6-85 (F3) and T-P6-93

## Instructions
1. Two anonymous function types with one call signature each, no construct signature, no property and no type parameter are the same type when their parameters (count, optionality, rest) and results are, by identity. Assignability both ways is not enough (it is not transitive, and `any` passes).
2. An object literal type maps to a declaration of its own per site: leave it refused, or prove the mapped types agree.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/overload-function-types.test.ts packages/front/test/overloaded-functions.test.ts` → exit 0: the filter parameter of `format`, optional and not, and pairs that differ in one parameter, the result, optionality or a rest (refused)
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- `DateInput | FormatOptions`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T16:21Z · wf136-impl-T-P6-98 · claimed → in-progress → review
- Did: `overloadGap` and `foreignArguments` (`lower/module.ts`) compare types by `typeKey`: the checker's identity, except that a function type literal, alone or as a constituent of a union, is keyed by what it states (`functionTypeKey`: each parameter's type, optional, rest; the result; each type by identity). No key, so refused as before when written twice: type parameters, a `this` parameter, a type predicate or an assertion, and any type whose declaration is not a `FunctionType` node.
  - The parameter types are read from the call signature, so a generic alias counts with its arguments (`Map1<number>` is `(n: number) => number`). The mapper gives an alias of a function type and the literal the same `fn`, so the two may be mixed.
  - Object type literals stay refused (instruction 2, first choice), inside a function type too.
  - spec: EL-COMP-005 §2 revision 1.39, EL-COMP-008 revision 1.107, CCR-EL-375.
- Acceptance:
  - `npx vitest run packages/front/test/overload-function-types.test.ts packages/front/test/overloaded-functions.test.ts` → exit 0. Nine functions written with literals have the TSIR, spans aside, of the same functions with the types named once; 24 pairs, each in a set of one overload and of two (there optional in the implementation), 6 admitted and 18 refused
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the regenerated census: tempo `TSL-E230` 4 → 3, `TSL-E103` 7 → 8 (`format`: `string | Date | FormatOptions`); nothing more is extracted, as the task says
  - hand-applied mutants → 19 of 19 killed (Probes)
  - `npx vitest run packages/front` → exit 0, 207 files, 9701 passed (it includes the panic sweep, `lower-panic.test.ts`). The commit after it adds two tests to `overload-function-types.test.ts` only, run by the first line above
  - `pnpm check` → deferred to §9 step 5
- Gates → exit 0 each: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-98`, `check-registries`, `check-links`, `check-ccr`, `--check` of `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, `drt-mutation.mjs --check-fresh`, `npx vitest run tests/vitest-projects.test.ts tests/check-plan.test.ts`, `npx vitest run packages/front/test/overload-implementations.test.ts packages/translate/test/overloaded-functions.test.ts packages/translate/test/overload-implementations.test.ts`; `run-check.mjs --step` 10, 67, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 83, 84, 85, 86, 88
- Baseline-only: yes (no failure in the suites run)
- Probes (mutation → a killing test of `overload-function-types.test.ts`):
  - compared by `typeId` again: the result → adder; one overload's parameter → single; the implementation's constituents → format
  - every function type literal passes → parameterType; a lone type gets no key → format; a union always keeps its identity → singleOptional
  - a union never keeps it; its other constituents not compared; its constituents not sorted → the union test (kind; absent; other)
  - any declaration with parameters taken for a literal → declaration; type parameters admitted → generic; predicate admitted → predicate; `this` admitted → thisParameter
  - rest not compared → rest; optional not compared → optional; parameter types not compared → parameterType; result not compared → result
  - a rest read at its element type → restReadonly; parameter types read at the written names → aliasArguments
- Regenerated artifacts: generality census (above); goldens, Lean corpus and DRT mutation report unchanged
- Hubs: none held
- Flakes: none
- Deviations: 1. `touches` amended on `main` before the edits (d967f4b7a): `overloaded-functions.test.ts` and its refused fixture, whose row `literalSingle` was the form this task admits (it now writes an object literal; a new row `functionSingle` is a refused pair of function types), and the generality census. 2. `{ (n: number): number }`, a type literal holding one call signature, is not compared by content: it is still refused when written in each signature, with the advice to name it. 3. The pairs are extracted without the type check, because TypeScript itself rejects some of them.
- Open: `format` needs `DateInput | FormatOptions` (`TSL-E103`, out of scope). A probe of a similar body suggests a further refusal behind it: `.filter(partFilter ?? …)`, a function value handed to `filter` over a local, is `TSL-E309`.
