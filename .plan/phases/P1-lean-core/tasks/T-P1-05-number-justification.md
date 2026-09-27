---
id: T-P1-05
title: "Number-model justification and boundary evidence (TCB note)"
phase: P1
lane: lean
status: claimed
owner: omp-lean-p1-06
claimed_at: 2026-09-27T05:40:12Z
size: S
priority: normal
depends_on: [T-P1-04]
human_gate: null
touches:
  - "spec/components/006-jsnum-semantics.md"
  - "spec/README.md"
  - ".reports/tsl/jsnum/**"
  - "scripts/grids/num-boundary.mjs"
kpis: []
adrs: [ADR-EL-008]
evidence: [EV-17]
ccr: CCR-EL-105
---

# T-P1-05 — Number-model justification and boundary evidence (TCB note)

> **Status:** `todo` · **Size:** S · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-04](T-P1-04-jsnum-impl-grid.md)
> **Unblocks:** [T-P1-EXIT](T-P1-EXIT-p1-exit.md)

## Goal

The JsNum spec has a 'Justification & trust' section with the IEEE-754 exactness argument written out, the boundary grid results attached as evidence, and the premise stated as a declared TCB assumption that every report carries.

## Why

The safe-integer exactness lemma can't be proved in Lean (there's no IEEE kernel model), and Z3 couldn't prove it within 90 s (EV-17). The honest route is a written argument, targeted evidence, and an explicit assumption (R-15).

## Read first

- [EV-17](../../../../.research/evidence/EVIDENCE-LOG.md)
- ECMA-262 §6.1.6.1
- IEEE-754-2019 §4.3 (rounding of exactly representable results)

## Deliverables

- the justification section (≈ 1 page)
- `.reports/tsl/jsnum/boundary-grid.json` (the Node results at ±2^53, ±(2^53−1), 2^52±1, …)
- a CCR row

## Instructions

1. State the lemma precisely: for integers a, b with |a|, |b|, |a∘b| ≤ 2^53 and ∘ ∈ {+, −, ×}, `fl(a ∘ b) = a ∘ b`.
2. Give the proof sketch: exact representability + correctly rounded operations.

## Acceptance criteria

- [ ] spec gates exit 0
- [ ] the boundary grid JSON is regenerated deterministically by `node scripts/gen-lean-grids.mjs --area num-boundary`
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't turn this into a Lean `axiom`.

## Out of scope

- An IEEE formalization in Lean (P8 research, if ever)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
