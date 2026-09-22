# 053 — Xavier Denis

**Cluster:** C6 — Rust-verification precedents (Aeneas lineage)
**Roster role:** Creusot creator
**PRD anchors:** §32 specs, §33 categories

## Why this engineer
Denis built Creusot around 'functional specifications': write the contract as a predicate over the language's own semantics, then verify. That is the closest existing workflow to PRD §32's spec-in-business-terms goal, done against real Rust semantics.

## References for Effect Lean
**Key works**
- **Creusot: a Foundry for the Deductive Verification of Rust Programs** — ICFEM 2022 (LNCS 13478), 2022. Canonical Creusot paper: WhyML encoding of Rust plus a specification language (contracts, invariants) — a good model for specifying the Effect subset.
- **Specifying and Verifying Higher-order Rust Iterators** — TACAS 2023 (LNCS 13993), 2023. Handling higher-order closures/iterators with prophecy-based encoding — the same hard problem appears with Effect's higher-order combinators (map/flatMap/forkJoin).
- [Vérification déductive de programmes Rust (Formal Verification of Rust Programs by Deductive Verification)](https://theses.hal.science/tel-04509328) — PhD thesis, Université Paris-Saclay, 2024. Complete walkthrough of building a deductive Rust verifier from scratch, including design dead ends.

**Repos & tools**
- [creusot-rs/creusot](https://github.com/creusot-rs/creusot) — Study how source-level contracts (pre/post, invariants) are desugared and how closures/higher-order code are encoded — nearest cousin to verifying Effect combinators.
