---
id: T-P1-04
title: "JsNum implementation and Node-derived grid tests"
phase: P1
lane: lean
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-27T00:44:25Z
size: L
priority: normal
depends_on: [T-P1-02, T-P1-03]
human_gate: null
touches:
  - "lean/TsLean/Num.lean"
  - "lean/TsLean/Tests/GridNum.lean"
  - "lean/TsLean/Tests.lean"
  - "scripts/gen-lean-grids.mjs"
  - "scripts/grids/num.mjs"
  - "lean/TsLean.lean"
  - "scripts/check-steps/49-lean-grids.mjs"
kpis: [TSL-S2, TSL-S7]
adrs: [ADR-EL-008]
evidence: [EV-04]
---

# T-P1-04 — JsNum implementation and Node-derived grid tests

> **Status:** `todo` · **Size:** L · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-02](T-P1-02-jsresult.md), [T-P1-03](T-P1-03-jsnum-spec.md)
> **Unblocks:** [T-P1-05](T-P1-05-number-justification.md), [T-P1-06](T-P1-06-jsstring.md), [T-P1-07](T-P1-07-array-builtins.md)

## Goal

`TsLean.Num` implements every row of the JsNum spec, and `scripts/gen-lean-grids.mjs` computes results **in Node** over a grid of special and boundary values and writes `#guard` lines into `Tests/GridNum.lean`, so `lake build` fails on any disagreement with JavaScript.

## Why

Grid tests turn 'our model matches JS' from a claim into a build failure. This is the cheapest strong evidence for the most dangerous part of the model (R-4, R-15).

## Read first

- `spec/components/006-jsnum-semantics.md`
- [JsNum reference](../../../reference/JSNUM-semantics.md)

## Deliverables

- `Num.lean`: `inductive JsNum`, `MAX_SAFE`, `isSafeInt`, checked `add/sub/mul/div/mod/neg/pow`, `floorDiv/truncDiv`, comparisons, `strictEq`, `isInteger/isSafeInteger/isFinite/isNaN`, `toJsStringDigits` (decimal for |i| < 10^21), bitwise ops via ToInt32/ToUint32 **with shift counts masked to 5 bits** (`1 << 32 === 1`), `Math.floor/ceil/trunc/round/abs/min/max/sign`; all returning `JsResult ε JsNum` where the op can fail
- `gen-lean-grids.mjs` (a dispatcher auto-loading `scripts/grids/<area>.mjs`, so later areas don't touch it) and `scripts/grids/num.mjs`: values `{0, 1, -1, 2, -7, 7, 2**52, 2**53-1, -(2**53-1), 2**53, 2**60, 1e20, 2**70, 1.5, NaN, Infinity, -Infinity}` (the **unsafe ints** catch the String()/division/floor rows that assume safety; review I1) × ops; encodes the JS result into the JsNum vocabulary (int / frac / nan / ±Inf) or `fail <reason>` where the spec says the model fails (the script knows the spec's failure rules and asserts the JS result is consistent, e.g. an unsafe result really exceeds MAX_SAFE); emits `#guard (JsNum.add (.int 3) (.int 5)).run = some (.ok (.int 8))`-style lines. `--check` verifies the committed file is current
- simp/grind lemmas: `add_int_safe : isSafeInt (a+b) → … = pure (.int (a+b))` and friends (used by P2 proofs)

## Instructions

1. Implement from the spec, not from the grid. The grid is the independent check.
2. Where JS gives a value the model can't represent (e.g. `1.5 + 1 = 2.5` → the model `fail nonIntegral`), the grid line asserts the model's `fail` **and** the generator asserts that the JS side is indeed non-integral. Both sides are checked.
3. Add check-step `49-lean-grids.mjs` (runs `node scripts/gen-lean-grids.mjs --check` before the lake steps).

## Acceptance criteria

- [ ] `node scripts/gen-lean-grids.mjs --check` exits 0
- [ ] `~/.elan/bin/lake build TsLean` exits 0 (all grid `#guard`s pass)
- [ ] grid size ≥ 14 values × every binary op (record the count)
- [ ] `node scripts/check-lean-axioms.mjs TsLean` exits 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- −0 is folded: the generator must map JS `-0` results to `int 0` and must never generate a sign-observing op (it's refused).
- `Int.tmod`/`Int.fdiv`/`Int.tdiv` names: check them in Lean 4.34 core (`Int.tmod`, `Int.fdiv`, `Int.tdiv`) before use.
- Don't prove bitwise facts with `bv_decide`: it adds a native-code axiom (`…_native.bv_decide.ax_…`) that fails the TSL-S5 gate (review I1). Use `decide`/`omega` over `Int` mod arithmetic.

## Out of scope

- Fractional arithmetic (future `frac` with values)
- A Float64 mode

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
