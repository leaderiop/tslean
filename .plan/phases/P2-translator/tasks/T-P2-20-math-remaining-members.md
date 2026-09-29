---
id: T-P2-20
title: "Register Math#ceil/trunc/round/sign/pow in the library registry and the translator table"
phase: P2
lane: front
status: claimed
owner: omp-proof-22
claimed_at: 2026-09-29T15:15Z
size: S
priority: normal
depends_on: [T-P2-18]
human_gate: null
touches:
  - "packages/front/src/registry/es.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/fixtures/expr/input.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/expr.test.ts"
  - "lean/TsLean/Tests/MathCallee.lean"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
---

# T-P2-20 — Register the remaining modelled `Math` members

> **Status:** `todo` · **Size:** S · **Lane:** front (+ translate table) · **Priority:** normal
> **Depends on:** [T-P2-18](T-P2-18-math-namespace-callees.md)
> **Unblocks:** any corpus function using `Math.ceil/trunc/round/sign/pow` (none today)

## Goal

T-P2-18 made static members of the global `Math` object lower as receiver-less `libCall`s, but only `floor`, `min`, `max`, `abs` have a registry entry (`packages/front/src/registry/es.ts`) and a `LIB_CALL_TABLE` row. The Lean facade (`lean/TsLean/Math.lean`) already models `ceil`, `trunc`, `round`, `sign` and `pow`. Register them so a call is a `libCall` onto `TsLean.Math.*` instead of an opaque external.

## Instructions

1. Add `fn("Math", "ceil"|"trunc"|"round"|"sign", 1)` and `fn("Math", "pow", 2)` (check the `fn` helper's owner type and arity semantics, `es.ts` lines ~11-40).
2. Add the five `LIB_CALL_TABLE` rows (`packages/translate/src/expr.ts`), monadic, one argument per parameter (not the list form: only `max`/`min` are variadic).
3. Tests: one front lowering test per member (receiver `null`), one translator emission test, and `#guard`s in `lean/TsLean/Tests/MathCallee.lean` against Node (`Math.round(2.5)` and `Math.round(-2.5)` are dormant over the integral v0 domain: guard integral inputs, `NaN`, `±Infinity`, `Math.sign(0)`, `Math.pow(2, 10)`, `Math.pow(x, 0)`, `NaN ** 0`).
4. `Math.pow(...)` with a spread stays refused (TSL-E214); a user namespace member call stays TSL-E213.

## Acceptance criteria

- [ ] each of the five members lowers to `libCall` with `receiver: null` (front test) and emits `TsLean.Math.<name>` (translator test)
- [ ] the new `#guard`s agree with Node output (record the Node commands)
- [ ] `gen-tsir-goldens --check` and `gen-corpus-lean --check` twice; `lake build TsLeanCorpus TsLean TsLean.Tests`; `node scripts/check-lean-axioms.mjs TsLean` exit 0
- [ ] `pnpm check` exits 0

## Out of scope

- Trigonometric/log/exp functions (EL-COMP-006 §7 stays refused); `Math.PI` and other constants.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
