---
id: T-PS-06
title: "Evaluate lean-smt (cvc5) for kernel-checked SMT goals"
phase: PS
lane: lean
status: claimed
owner: omp-lean-p1-06
claimed_at: 2026-09-27T09:47Z
size: M
priority: normal
depends_on: [T-P1-09]
human_gate: null
touches:
  - ".plan/reports/PS-lean-smt-eval.md"
kpis: [TSL-E6]
adrs: [ADR-EL-015]
evidence: []
---

# T-PS-06 — Evaluate lean-smt (cvc5) for kernel-checked SMT goals

> **Status:** `todo` · **Size:** M · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-09](../../P1-lean-core/tasks/T-P1-09-spec-facade.md)
> **Unblocks:** [T-PS-EXIT](T-PS-EXIT-ps-exit.md)

## Goal

A written evaluation of lean-smt (cvc5 with proof reconstruction): does it build on our Lean pin without Mathlib, which `TsLean` VC shapes it closes, how fast, with what proof sizes, and a recommendation for H-6.

## Why

Doc 11: Z3 answers can't become PROVEN, but cvc5 via lean-smt produces kernel-checked proofs. It's a potential automation win for TSL-E6, with a toolchain-lag risk (lean-smt on Lean 4.33 vs our 4.34, R-5).

## Read first

- https://github.com/ufmg-smite/lean-smt
- lean-smt paper arXiv 2505.15796
- [DECISIONS-NEEDED H-6](../../../DECISIONS-NEEDED.md)

## Deliverables

- the report (a build log, a benchmark on ≥ 20 VCs from the P2 proof port, the axioms of the produced proofs, a recommendation)

## Instructions

1. Evaluate in a scratch Lake project outside the repo. Don't add the dependency to the repo (that's H-6).

## Acceptance criteria

- [ ] the report exists, with reproducible commands and numbers
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- If lean-smt needs a different toolchain, measure on that toolchain and state the gap. Don't upgrade the repo.

## Out of scope

- Adopting it (needs H-6)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
