# 051 — Vytautas Astrauskas

**Cluster:** C6 — Rust-verification precedents (Aeneas lineage)
**Roster role:** Prusti lead developer
**PRD anchors:** §32 specs, §40 CLI

## Why this engineer
Astrauskas drove Prusti's quest to verify a mainstream language with flow-sensitive specs and a separate Viper encoding — an alternative architecture (external solver + intermediate verification language) worth benchmarking against direct Lean generation.

## References for Effect Lean
**Key works**
- **Leveraging Rust Types for Modular Specification and Verification** — OOPSLA 2019 (Proc. ACM Program. Lang. 3, art. 147), 2019. The canonical Prusti paper: mapping type-system facts to verification permissions/facts — directly analogous to encoding Effect's type/track structure as verification assumptions.
- **The Prusti Project: Formal Verification for Rust** — NFM 2022 (LNCS 13260), 2022. Concise tooling overview: how a production verifier is structured (MIR→Viper encoding, spec attributes, error reporting).

**Repos & tools**
- [viperproject/prusti-dev](https://github.com/viperproject/prusti-dev) — Study the MIR→Viper encoding layer: a worked example of lowering a real language IR to verification conditions.
