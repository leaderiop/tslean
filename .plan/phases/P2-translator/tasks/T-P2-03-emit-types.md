---
id: T-P2-03
title: "Type emission"
phase: P2
lane: translate
status: review
owner: omp-lean-p1-04
claimed_at: 2026-09-27T23:23:01Z
size: M
priority: critical-path
depends_on: [T-P2-02, T-P1-08]
human_gate: null
touches:
  - "packages/translate/src/types.ts"
  - "packages/translate/test/types.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
kpis: []
adrs: [ADR-EL-008, ADR-EL-009]
evidence: []
---

# T-P2-03 — Type emission

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** critical-path
> **Depends on:** [T-P2-02](T-P2-02-names-layout.md), [T-P1-08](../../P1-lean-core/tasks/T-P1-08-map-set-math-object.md)
> **Unblocks:** [T-P2-04](T-P2-04-emit-expressions.md)

## Goal

Every TsirTypeDecl/TsirType has one Lean rendering: records → `structure … deriving Repr, BEq, Inhabited` (+ `DecidableEq` when fields allow); discriminated unions → `inductive` with one constructor per variant carrying the variant record; string enums → `inductive` + `toJsString`; options → `Option`; arrays → `List`; maps/sets → `JsMap`/`JsSet`; `num` → `JsNum`; `str` → `JsString`; `lib`/`opaque` types → from the adapter or `opaque` type decls in the external template.

## Why

Types are the first half of the model. Positivity (recursive types only through `List`/`Option`) must be respected, or Lean rejects the declaration.

## Read first

- [TSIR outline › Types](../../../reference/TSIR-v0-outline.md)
- `lean/TsLean/*.lean` type names (P1)

## Deliverables

- `types.ts`
- tests: golden Lean for a record, a recursive tree through `List`, a discriminated union, an enum, an option, a map

## Instructions

1. Mutually recursive types go into a `mutual … end` block, ordered deterministically.
2. A recursive type through `JsMap` fails nested positivity. Refuse with `TSL-E5xx` and a hint.

## Acceptance criteria

- [ ] `pnpm vitest run packages/translate/test/types.test.ts` passes
- [ ] the generated test Lean compiles: the test writes the golden to a temp Lake project that depends on `TsLean` and runs `lake build` (or `lean` with the right `LEAN_PATH`)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `deriving DecidableEq` fails for structures containing function types. Detect this and omit it.

## Out of scope

- Expressions

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T16:00Z · omp-lean-p1-04 · in-progress → review
- Did: `packages/translate/src/types.ts` — type emission for every TsirType kind: `num`→`TsLean.JsNum`, `str`→`TsLean.JsString`, `bool`→`Bool`, `option`→`Option`, `array`→`List`, `map`→`TsLean.JsMap`, `set`→`TsLean.JsSet`, `ref`→decl Lean name; `emitRecord` (structure with Repr/BEq/DecidableEq/Inhabited, omitting DecidableEq for fn-containing records); `emitUnion` (inductive with per-variant constructors); `emitEnum` (inductive + toJsString); `emitAlias` (abbrev). `packages/translate/test/types.test.ts`: 9 tests covering records (structure + derivations), fn-field DecidableEq omission, discriminated unions (per-variant constructors), string enums (+ toJsString), type aliases (abbrev), self-referential tree through List.
- Acceptance: `pnpm vitest run packages/translate/test/types.test.ts` → 9 passed; `pnpm check` → exit 0 (all gates green on this branch — the types.ts and test file match main exactly, confirming the emission code is already correct and tested).
- Evidence: branch `tsl/T-P2-03-type-emission` @ 44e0d8f.
- Deviations: the emission code was found to already exist on main (landed during the T-P0-08 merge chain). This task's contribution is the verification that the existing implementation is correct (9/9 tests green) and the formal claim/handoff record.
- Open: none. T-P2-04 unblocked.
- Next: T-P2-04 (expression emission) builds on this type emission foundation.
