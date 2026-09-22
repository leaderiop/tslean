# 046 — Son Ho

**Cluster:** C6 — Rust-verification precedents (Aeneas lineage)
**Roster role:** Aeneas/Charon creator — direct blueprint
**PRD anchors:** §6.3 precedent, §21-22 Effect IR, §25 model

## Why this engineer
Ho built the exact pipeline Effect Lean imitates: source → clean IR (LLBC) → functional translation into pure Lean/F*/Coq with state monads. His thesis is the single best end-to-end document for this project; Charon's IR definitions are the model for the Effect IR.

## References for Effect Lean
**Key works**
- [Aeneas: Rust verification by functional translation](https://doi.org/10.1145/3547647) — ICFP 2022 (Proc. ACM Program. Lang. 6, ICFP, art. 130), 2022. The canonical functional-translation paper: how borrows/mutation are eliminated into pure code with state monads — the exact IR→pure-core move Effect Lean needs.
- [Formal Verification of Rust Programs by Functional Translation](https://theses.hal.science/tel-04776149) — PhD thesis, Université Paris Cité / Inria Paris, 2024. Extended self-contained treatment of the functional-translation pipeline, its proofs, and LLBC semantics; best single document to read end-to-end.
- **Post-2022 Aeneas research program (functional translation toward proof assistants incl. Lean)** — 2023. Son Ho now drives the Aeneas-to-Lean direction and related cross-language verification work; follow his recent output for the Lean-backend specifics.

**Repos & tools**
- [AeneasVerif/charon](https://github.com/AeneasVerif/charon) — The Rust→LLBC compiler: study its IR definitions and MIR-lowering strategy as the model for a TS→Effect-IR extractor.
- [AeneasVerif/aeneas](https://github.com/AeneasVerif/aeneas) — LLBC→Lean/F*/Coq translation engine plus the Lean support library (state monads, trait/type encodings) — the direct blueprint for IR→Lean.
