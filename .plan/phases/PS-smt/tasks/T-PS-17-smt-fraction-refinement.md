---
id: T-PS-17
title: "SMT precision after T-PS-15: re-solve cannot try a second fraction magnitude, and order havocs have no transitivity"
phase: PS
lane: smt
status: claimed
owner: claude-impl-ps17
claimed_at: 2026-09-30T15:06:13Z
size: M
priority: normal
depends_on: [T-PS-15]
human_gate: null
touches:
  - "packages/smt/src/encode.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/src/solve.ts"
  - "packages/smt/test/**"
  - "packages/cli/test/smt-differential.test.ts"
  - "spec/components/010-smt-analyzer.md"
  - "spec/README.md"
kpis: [TSL-C6]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-178
---

# T-PS-17 — Fraction magnitudes in re-solve, order transitivity

> **Status:** `todo` · **Size:** M · **Lane:** smt · **Priority:** normal
> **Found by:** the T-PS-15 review (omp-reviewer-2, 2026-09-30). Precision only: every shape below ends `unconfirmed`, never a wrong BOUNDED or REFUTED (pinned in the differential harness).

## Goal

Fewer unconfirmed havoc answers on fraction-heavy properties, with BOUNDED and REFUTED as sound as today.

## Why (measured, depth 3, harness shapes of the T-PS-15 review)

1. **Re-solve blocks every fraction at a position.** `inputClass` reduces a fraction to "is a fraction" + identity pattern (all replay can see), so the first block excludes all fractional values of that input; the next model must use an integer. A property whose only real counterexamples are fractions other than the representatives (`rvRoundNegZero`-style ranges such as `-0.5 < x < 0`, where both representative sets fall outside the requires) is never confirmed. A replay-side choice of magnitude (e.g. picking a representative inside the model's decoded order constraints, or a third representative set derived from the literals the function compares against) would reach them.
2. **No transitivity between order havocs.** `ltCycle` / `rvTrans` (`a < b && b < c && c <= a`) have only unconfirmable havoc models. A bounded transitivity instance over the terms of the query (not a quantifier) is sound: `<=` on finite non-NaN numbers is a total preorder.
3. **Fraction vs integer literal direction.** With `x` an unsafe-integer model value and `-0.5` a literal, `x > -0.5` is a free havoc (rvRoundNegZero decoded `x = -2^53`); relating a fraction's literal value to integers (`-1 < -0.5 < 0`) would prune such models.

## Acceptance criteria

- [ ] each item has a harness shape pinning the sharper verdict against Node
- [ ] no BOUNDED contradicted by the harness grids; every exact counterexample still confirms
- [ ] spec 010 updated with a CCR if the encoding rules change
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
