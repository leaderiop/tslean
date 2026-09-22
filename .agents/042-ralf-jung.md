# 042 — Ralf Jung

**Cluster:** C5 — Verified compilers & source↔model correspondence
**Roster role:** RustBelt, Miri interpreter
**PRD anchors:** §46 differential validation, §29 Level 1

## Why this engineer
Jung built Miri, an interpreter used as the ground-truth oracle against which the formal model is tested — the exact mechanism PRD §46 wants for Effect-runtime-vs-Lean-model differential testing. His semantic soundness criteria define what 'the model matches the language' should mean.

## References for Effect Lean
**Key works**
- [RustBelt: Securing the Foundations of the Rust Programming Language (PhD thesis)](https://plv.mpi-sws.org/rustbelt/thesis.pdf) — PhD dissertation, Saarland University, 2020. Single-document end-to-end blueprint for a semantic soundness project in a proof assistant — closest analogue to Effect Lean's correspondence program.
- [Miri (interpreter for Rust's mid-level IR)](https://github.com/rust-lang/miri) — GitHub, rust-lang/miri, 2016. Definitive precedent for using an IR interpreter as a differential-testing oracle — exactly Effect Lean's plan for validating extracted Lean against the TS source.
- [Stacked Borrows: An Aliasing Model for Rust (with Dreyer et al.)](https://plv.mpi-sws.org/rustbelt/stacked-borrows/) — PLDI, 2019. Model-derivation-by-testing methodology: propose semantics, validate against real programs at scale — applicable to pinning TS/JS semantics for the IR.

## Study first
1. Miri architecture: IR interpreter + UB detection as testing oracle
2. PhD-thesis-scale structure of a semantic soundness project
3. Model-derivation-by-testing (Stacked/Tree Borrows)
