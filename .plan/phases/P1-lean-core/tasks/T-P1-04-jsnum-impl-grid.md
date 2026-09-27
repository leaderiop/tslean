---
id: T-P1-04
title: "JsNum implementation and Node-derived grid tests"
phase: P1
lane: lean
status: review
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

### 2026-09-27T01:48Z · omp-lean-p1-04 · in-progress → review
- Did: `lean/TsLean/Num.lean` — full JsNum model per EL-COMP-006: `JsNum`, `MAX_SAFE`, `safeInt` (+ `Decidable` instance), `isSafeInt`, predicates (`isInteger/isSafeInteger/isFinite/isNaN`), checked `add/sub/mul/div/mod/pow`, composed `floorDiv/truncDiv`, `lt/le/gt/ge`, `strictEq`, `toJsStringDigits`/`toJsString`, ToInt32/ToUint32 bitwise ops with 5-bit-masked shift counts, `floor/ceil/trunc/round/abs/min/max/sign` (NaN-first variadic min/max), and simp lemmas `safeInt_neg/add_int_safe/sub_int_safe/mul_int_safe/div_int_exact/mod_int/floorDiv_int_safe/truncDiv_int_safe/neg_int/pow_int_safe`. Ops live in `namespace TsLean.JsNum` so guards read `JsNum.add …` as the deliverable specifies; imports appended to `lean/TsLean.lean` and `lean/TsLean/Tests.lean` (append-only blocks). `scripts/gen-lean-grids.mjs` (dispatcher, auto-loads `scripts/grids/<area>.mjs`, `--check` mode) + `scripts/grids/num.mjs` (17 values × all ops, Node-computed, with per-row spec consistency assertions) → generated `lean/TsLean/Tests/GridNum.lean`; `scripts/check-steps/49-lean-grids.mjs` runs `--check` before the lake steps. All 6330 guards pass: the model matches Node.
- Acceptance: `node scripts/gen-lean-grids.mjs --check` → exit 0; `~/.elan/bin/lake build TsLean` → exit 0; `~/.elan/bin/lake build TsLean.Tests` → exit 0, all grid `#guard`s pass (39 s decide); grid size = 17 values × 21 binary ops over all pairs (6069 pair rows) + 221 unary + 24 shift-mask + 14 min/max list rows + 2 zero-arg rows = 6330 guards; `node scripts/check-lean-axioms.mjs TsLean` → exit 0 (314 declarations, clean — no axiom/sorry/admit/native_decide); `node scripts/check-plan.mjs` → exit 0; `pnpm check` → exit 0 (85 s, incl. vitest 293 passed and the new step 49); generator double-run → byte-identical (`sha1sum` 75bffa69…7c4511904e73c537); `git diff --stat main...HEAD` shows only the touches paths (+ task file).
- Evidence: branch `tsl/T-P1-04-jsnum-impl-grid` @ 2d8bf63 + follow-ups; generated grid `lean/TsLean/Tests/GridNum.lean` (6388 lines).
- Deviations: (1) the grid caught two real model defects during development, fixed in both Lean and the generator: `div`/`floorDiv`/`truncDiv` infinity÷int rows now apply the sign rule (`Infinity / -7 = -Infinity`; the plan reference row "±Inf / int j≠0 → ±Inf by sign rule" was already normative), and `min/max` now scan for NaN before any frac comparison (JS `Math.min(1.5, NaN) = NaN`; a plain fold made position matter). (2) `floorDiv`/`truncDiv` extend §3.1 to non-int operands by composing the §3 division rows (NaN → nan, ∞/int≠0 → signed ∞, int/∞ → int 0, i/0 → signOfZero); the table only tabulates safe ints and this composition keeps JS agreement (grid rows included). (3) `pow` never evaluates an unbounded exponentiation: `i ∈ {0, ±1}` rows use closed forms (parity for −1) and `|i| ≥ 2` requires `j < 53`, because `Int.pow 1 2^53−1` panics the Lean runtime ("Nat.pow exponent is too big"); `pow_int_safe` consequently takes `hj53 : j < 53` and `hbase` side conditions. (4) `num.mjs` adds 8 dedicated shift-count pairs (`1 << 32 === 1` et al.) beyond VALUES×VALUES so the 5-bit mask is exercised directly.
- Open: JSON.stringify row of §5 is deliberately not modeled here (needs a JSON value domain; belongs with the P5 JSON adapter work). `build` artifacts under `.lake/` are untracked, as elsewhere.
- Next: T-P1-05 (number justification) and T-P1-06 (JsString) can build on `TsLean.Num`; spec lemmas are `apply`-ready for P2 proofs.
