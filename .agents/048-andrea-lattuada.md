# 048 — Andrea Lattuada

**Cluster:** C6 — Rust-verification precedents (Aeneas lineage)
**Roster role:** Verus co-creator
**PRD anchors:** §32 specs, §34 proof obligations

## Why this engineer
Lattuada's Verus verifies Rust by embedding specs and linear ghost types in the source — a design alternative to a separate IR that Effect Lean must consciously adopt or reject. Verus's state-machine spec style also matches the idempotency/state-machine use cases.

## References for Effect Lean
**Key works**
- **Verus: Verifying Rust Programs using Linear Ghost Types** — ICFP 2023 (Proc. ACM Program. Lang. 7, ICFP), 2023. Shows embedding specs/proofs in the source language instead of a separate IR — a design alternative Effect Lean should consciously adopt or reject.
- **Verus: A Practical Foundation for Systems Verification** — EMSOFT 2024 / ACM TECS, 2024. The systems-perspective paper: what it takes to verify real Rust (extern specs, opaque models, proof engineering) — transfers directly to verifying real TS.

**Repos & tools**
- [verus-lang/verus](https://github.com/verus-lang/verus) — Study its encoding of Rust semantics into Boogie/SMT conditions and its ghost-type/trait machinery — useful contrast to a pure-Lean VC approach.
