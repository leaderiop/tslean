---
id: T-P6-680
title: "Two different numbers are never one value in a theorem: a fraction carries its value, and 0 and -0 are not silently equal"
phase: P6
lane: lean
status: claimed
owner: obj-O1
claimed_at: 2026-12-30T01:19Z
size: L
priority: critical-path
depends_on: [T-P6-293]
human_gate: null
touches:
  - "lean/TsLean/Num.lean"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/changes/CCR-EL-680.md"
kpis: [TSL-S1]
adrs: [ADR-EL-008, ADR-EL-019]
evidence: []
ccr: CCR-EL-680
---

# T-P6-680 — Two different numbers are one value in a theorem

> **Filed and claimed 2026-12-30 under PROTOCOL §16** (O1) by obj-O1 on the coordinator's order; found by a16a6959638695214 while it reviewed T-P6-311.

## Goal
No theorem is PROVEN in silence because the model holds two different JavaScript numbers as one value.

## Why
**Three false PROVENs**, `ts-lean verify` on 593cde2a1:

```ts
export const same = (x: number): number => (Number.isFinite(x) ? (Number.isInteger(x) ? x : 0.5) : x)
export const tenth = (): number => 0.1
export const fifth = (): number => 0.2
export const zero = (): number => 0
export const minus = (): number => -0
```

- `A.tenth = A.fifth` by `rfl`: every fraction is `JsNum.frac`
- `∀ x, A.same x = pure x` by cases: Node gives `same(0.25)` = 0.5
- `A.zero = A.minus` by `rfl`: `-0` is folded into `int 0`; `Object.is` and `1 / x` tell them apart

T-P6-293 closed this for the arguments of externals only.

## Instructions
1. **First question, answered here before anything is built:** can the value itself be repaired without the arithmetic of T-P11? A fraction, a number outside the exact range and `-0` carry their identity, so that two different ones are never provably equal, and arithmetic on them stays refused as today. With measurements: Lean text, proofs that break, goldens, build time, and which of T-P11-02 to 05 it takes over or prepares.
2. If a part is not feasible here: a theorem whose statement compares values that can hold such a number has a named condition, exactly where it applies, and the root goes to T-P11 with a higher priority.
3. The number stands also inside a field, a list, a map, an `unknown`, a thrown value and a text; the claim can hide behind a definition or a lemma, be an inequality, or have the equality as its premise.
4. Name the other values that the model merges (lone surrogates, functions, symbols, `Unknown.other`, objects by identity, the order of keys, an own key that holds `undefined`). Only name them.

## Acceptance criteria
- [ ] The answer to instruction 1 stands here with its measurements
- [ ] Each program above, and one for each place of instruction 3: no silent PROVEN; red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] The words of the numbers entry are agreed with the author of T-P6-311
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
Arithmetic on fractions (T-P11-02 to T-P11-05).

## Handoff log
