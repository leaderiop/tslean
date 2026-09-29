---
id: T-P2-20
title: "Register Math#ceil/trunc/round/sign/pow in the library registry and the translator table"
phase: P2
lane: front
status: review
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

- [x] each of the five members lowers to `libCall` with `receiver: null` (front test) and emits `TsLean.Math.<name>` (translator test)
- [x] the new `#guard`s agree with Node output (record the Node commands)
- [x] `gen-tsir-goldens --check` and `gen-corpus-lean --check` twice; `lake build TsLeanCorpus TsLean TsLean.Tests`; `node scripts/check-lean-axioms.mjs TsLean` exit 0
- [x] `pnpm check` exits 0

## Out of scope

- Trigonometric/log/exp functions (EL-COMP-006 §7 stays refused); `Math.PI` and other constants.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-proof-22 · in-progress → review
- Did: registry `fn("Math", ceil|trunc|round|sign, 1)` and `fn("Math", "pow", 2)` in `packages/front/src/registry/es.ts`; five monadic `LIB_CALL_TABLE` rows onto `TsLean.Math.*`; front lowering test per member (receiver `null`, one argument per parameter), `Math.pow(...spread)` still TSL-E214, translator emission test, 44 new `#guard`s in `lean/TsLean/Tests/MathCallee.lean`. Failing-first: with the two `src` diffs stashed the three new/updated tests fail.
- Facade semantics checked against Node (fresh runs): `ceil/trunc/round` fix integers, NaN and both infinities (Node: `Math.ceil(NaN)=NaN`, `Math.round(Infinity)=Infinity`, `Math.trunc(-7)=-7`); a `frac` (the erased non-integer, where Math.round's half-toward-+Infinity rule (`Math.round(2.5)=3`, `Math.round(-2.5)=-2`) and the `-0` results of `Math.ceil(-0.5)`, `Math.round(-0.4)` live) is a model failure `nonIntegral`, never a wrong value. `Math.ceil(-0)`, `Math.trunc(-0.5)`, `Math.sign(-0)` are `-0` in JS and `int 0` in the model (EL-COMP-006 §2 signed-zero fold, as decided there). `sign`: 1, -1, 0, NaN, ±Infinity match Node. `pow`: a 1375-case Node grid (bases -40..40, exponents 0..60, exact BigInt result safe) shows `Math.pow` and `**` exact with 0 deviations, the model matches on that domain (`0**0=1`, `x**0=1`, `(-1)**odd=-1`). Not faithfully modelled, therefore the model fails `unsupported` (never a value): `NaN ** 0` (JS 1), `1 ** Infinity` and `(-1) ** Infinity` (JS NaN), negative or fractional exponents (`2**-1 = 0.5`, `(-8)**(1/3) = NaN`, `0**-1 = Infinity`), infinite exponents (`2**Infinity = Infinity`), results beyond the safe range (`2**53`, `10**308`). These stay registered `modelled` because the failure is a faithful non-answer; refusing them at the front-end would need value-level analysis.
- Acceptance: front `1132 tests` pass; `gen-tsir-goldens --check` and `gen-corpus-lean --check` twice byte-identical (census: no corpus function uses these members, goldens unchanged); `lake build TsLean.Tests` ok (MathCallee); `lake build TsLeanCorpus TsLean TsLean.Tests` ok; `check-lean-axioms` TsLean and TsLeanCorpus clean; `pnpm tsc -p packages/tsconfig.json` 0; `pnpm check` exit 0.
- Open: none. Note: this branch is based on main 0aa40e7, not on the T-P2-22 branch; both append to `registry/es.ts` and `translate/src/expr.ts` `LIB_CALL_TABLE` (append-only areas), expect a trivial textual rebase.
