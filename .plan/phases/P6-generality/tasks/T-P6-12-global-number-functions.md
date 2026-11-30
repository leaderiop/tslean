---
id: T-P6-12
title: "The global functions `parseInt` and `parseFloat` resolve to the catalogue rows of `Number.parseInt`/`Number.parseFloat`; `isNaN` and `isFinite` get rows of their own"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/tsir/src/builtins/es/number.ts"
  - "packages/tsir/src/builtins/es/index.ts"
  - "packages/tsir/test/**"
  - "packages/front/test/**"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-005, ADR-EL-008]
evidence: []
ccr: null
---

# T-P6-12 — The global functions `parseInt` and `parseFloat` resolve to the catalogue rows of `Number.parseInt`/`Number.parseFloat`; `isNaN` and `isFinite` get rows of their own

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** T-P6-02, generality census construct gap **#9** — `TSL-E213` *callee parseInt names an ambient declaration*: 2 declarations in 2 libraries (compare-versions 1, zod 1) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

A call of the global `parseInt` or `parseFloat` (resolved by declaration origin to `lib.es5.d.ts`, never by name) lowers to the existing `Number.parseInt`/`Number.parseFloat` rows (ECMA-262 §21.1.2.12–13: they are the same function objects); global `isNaN`/`isFinite`, which coerce their argument unlike `Number.isNaN`/`Number.isFinite`, get rows of their own or a located refusal.

## Why

The built-in catalogue lists only the `Number` statics (`packages/tsir/src/builtins/es/number.ts`), so the global names are ambient values with no model. Ninth construct gap; small, but every numeric-parsing library uses them.

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `compare-versions@497a7e0` `v:src/utils.ts#tryParse`: Identifier does not resolve to a local or a collected declaration: callee parseInt names an ambient declaration (a .d.ts value the host provides): its value is not in the program
- `zod@ca42965` `v:src/types.ts#floatSafeRemainder`: Identifier does not resolve to a local or a collected declaration: callee parseInt names an ambient declaration (a .d.ts value the host provides): its value is not in the program

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- `packages/tsir/src/builtins/es/number.ts` and `packages/tsir/src/builtins/es/index.ts` (the catalogue extension point, append-only per PROTOCOL §8)
- [ADR-EL-005](../../../../spec/decisions/005-recognize-by-declaration-origin.md) (recognise by declaration origin)
- [ADR-EL-008](../../../../spec/decisions/008-jsnum-checked-safe-integers.md)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- catalogue rows for the global functions (aliases of the Number rows, or their own)
- tests and DRT rows

## Instructions

1. Add the global functions to the catalogue keyed by their resolved origin (the `lib.es5.d.ts` declarations), as aliases of the `Number` rows where the spec says they are the same function.
2. `isNaN`/`isFinite`: a row whose argument is `number` only (no coercion needed), refused for any other argument type with a registered code.
3. DRT `parseInt` with and without a radix on generated strings (leading whitespace, signs, `0x`, out-of-range radix) against Node.

## Acceptance criteria

- [ ] tests: both census declarations no longer carry TSL-E213 for `parseInt` — `pnpm vitest run packages/tsir/test/<the catalogue test>` → exit 0
- [ ] DRT agreement with Node
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Resolve by origin: a program that declares its own `parseInt` must not get the built-in row (ADR-EL-005).

## Out of scope

- Other ambient globals (`Intl`, `Symbol`; single-library in the census)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
