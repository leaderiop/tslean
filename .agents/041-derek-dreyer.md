# 041 — Derek Dreyer

**Cluster:** C5 — Verified compilers & source↔model correspondence
**Roster role:** RustBelt & Iris
**PRD anchors:** §29 correspondence, §27 contracts

## Why this engineer
Dreyer's group gave a real production ecosystem (Rust) a formal semantic story built on Iris. RustBelt is the existence proof that a mainstream language with a macro-heavy ecosystem — like TS+Effect — can be given machine-checked semantics incrementally.

## References for Effect Lean
**Key works**
- [RustBelt: Securing the Foundations of the Rust Programming Language (with Jung et al.)](https://plv.mpi-sws.org/rustbelt/popl18/) — POPL, 2018. The best modern case study of semantic (not syntactic) soundness for a production language — the model for giving the TS subset a semantic specification in Lean.
- [Iris: a framework for higher-order concurrent separation logic (journal overview with Jung, Krebbers et al.)](https://iris-project.org) — JACM 64(6), 2017. Modular machinery for defining and reasoning about language semantics inside a proof assistant — reusable ideas for Effect IR semantics and effect invariants in Lean.
- [Stacked Borrows: an aliasing model for Rust (with Jung et al.)](https://plv.mpi-sws.org/rustbelt/stacked-borrows/) — PLDI, 2019. Iterating a semantic model against real programs and massive testing — a workflow for pinning down the TS/JS semantics the extractor must preserve.

## Study first
1. Semantic type soundness via logical relations (RustBelt)
2. Semantics-in-a-proof-assistant (Iris)
3. Trusted-base discipline: what RustBelt leaves unverified
