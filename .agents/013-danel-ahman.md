# 013 — Danel Ahman

**Cluster:** C2 — Algebraic effects & handlers
**Roster role:** coeffects & graded modalities
**PRD anchors:** §24 types, §26 services

## Why this engineer
Ahman's graded modalities treat requirements as part of the computation's type — the principled version of threading `R` through the IR instead of global assumptions. Directly informs how services appear in generated Lean types (`Effect Env E A`).

## References for Effect Lean
**Key works**
- **Fibrational coeffects (Coeffectful computations via fibred indexes)** — TLCA 2014 (revised in LMCS), 2014. Coeffects capture computational requirements/environment demands — exactly the 'requirements channel' of an Effect-TS layer stack, formalizable as graded comonads in Lean.
- **Handling Algebraic Effects in a Language with Second-Class Functions (seam: handlers with graded modalities)** — ICFP 2020 (seam language, PACMPL 4), 2020. Integrates handlers with graded modalities in a real language — a proven design for pairing effectful operations with requirement annotations your Lean IR can type-check.
- **Deep handlers (with Bauer: Runners in action)** — Ghent functional programming / formalization work on effect handlers in Agda/Lean, 2020. Mechanized handler semantics useful as prior art when embedding the effect calculus in Lean 4's type theory.

## Study first
1. Fibrational coeffects (TLCA 2014)
2. Handling Algebraic Effects in a Language with Second-Class Functions (ICFP 2020)
