---
id: T-P5-09
title: "JSON.parse boundary: a guarded unknown result and the ASSUMED cast"
phase: P5
lane: adapters
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P5-06]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/adapters/json.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/adapters/json.ts"
  - "lean/TsLean/Lib/Json.lean"
  - "packages/front/test/adapter-json.test.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-C1]
adrs: [ADR-EL-016]
evidence: []
---

# T-P5-09 — JSON.parse boundary: a guarded unknown result and the ASSUMED cast

## Goal

`JSON.parse(s)` becomes a verified trust boundary: its result is `unknown`-typed and is admitted only through verified narrowing guards (`typeof v === "number"`, `Array.isArray`, field tests), or through an explicit cast `JSON.parse(s) as T` recorded as an ASSUMED `cast` assumption. Today both shapes are refused (`TSL-E100`: the lib result is `any`; `TSL-E101`: `unknown` is not modelled in v0).

## Why

The JSON half of T-P5-06's Goal that T-P5-06 could not deliver inside its touches (its handoff, 2026-11-30): there is no `unknown` TSIR type, no Lean carrier for a parsed JSON value, and no external whose result type is chosen per call site. JSON is the most common trust boundary in business code (T-P5-06 Why).

## Read first

- `.plan/phases/P5-adapters/tasks/T-P5-06-json-adapter.md` (the handoff entry)
- `spec/components/011-effect-adapter.md` §12
- `spec/components/007-ownership-tier1.md` §6 (exactness; the `JSON.parse(src)` counterexample)

## Deliverables

- an `unknown` TSIR type (schema version bump) with a Lean carrier for a parsed JSON value (`TsLean.Json.Value`), `JSON.parse` modelled as a fallible parse into it (a `SyntaxError` is a throw), and the guard forms that narrow it
- the cast `JSON.parse(s) as T` as an `assumeCast` with a located `cast` assumption (ASSUMED), its DRT generator producing only `T` values
- tests at `extractProgram`, a corpus example under DRT

## Instructions

1. Decide the representation with the TSIR owners first (schema change: every consumer of `TsirType` sees a new kind).

## Acceptance criteria

- [ ] a guarded `JSON.parse` result and a cast are extracted, translated, built and DRT-green on a corpus example
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `JSON.parse` of a numeric literal beyond the safe range rounds (`JSON.parse("9007199254740993")` is `9007199254740992`): the number rows of EL-COMP-006 must decide it, never the mathematical integer.
- A record type of a cast says nothing about extra keys at runtime (EL-COMP-007 §6 counterexample): the cast value is not exact.

## Out of scope

- A reviver; `JSON.stringify` (T-P5-06, T-P5-10)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
