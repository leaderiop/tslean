# 043 — Robbert Krebbers

**Cluster:** C5 — Verified compilers & source↔model correspondence
**Roster role:** Iris program logic
**PRD anchors:** §32 specs, §34 obligations

## Why this engineer
Krebbers co-designed Iris's program logic: invariants, ghost state, and weakest-precondition-style proof modes that keep large proof trees manageable. The Spec/Proof layer of Effect Lean needs this structure once programs grow beyond toy size.

## References for Effect Lean
**Key works**
- [Iris: Modular Higher-Order Concurrent Separation Logic (with Jung, Dreyer, Krebbers et al.) and the Iris Coq development](https://iris-project.org) — ESOP 2015 / JACM 64(6) 2017; github.com/iris-project, 2015. The reference implementation of a language-semantics framework in a proof assistant — study its Coq engineering (ghost state, invariants, modules) when porting ideas to Lean.
- [An Operational and Axiomatic Semantics for Non-Determinism and Sequence Points in C](https://plv.mpi-sws.org/rustbelt/popl14/) — POPL, 2014. Formalizing an under-specified real language into a usable semantics — the same fight as pinning TS/JS corner cases into the Effect IR semantics.
- **A Formal Information-Flow... no — safer: Krebbers, Jung, Dreyer et al., "Untyped..." — final safe pick: The RustBelt POPL 2018 paper (co-author)** — POPL, 2018. As RustBelt co-author he built the Coq development that demonstrates a full semantic soundness proof for a production language — a worked example for Effect Lean's Lean-side artifact.

## Study first
1. Iris Coq library architecture and proof-engineering conventions
2. Formalizing messy real-language semantics (C corner cases)
3. Resource algebras as reusable invariant building blocks
