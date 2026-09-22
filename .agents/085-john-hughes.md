# 085 — John Hughes

**Cluster:** C11 — Testing, differential validation & review
**Roster role:** QuickCheck methodology; property taxonomies
**PRD anchors:** §46 differential validation, §49 PBT

## Why this engineer
Hughes' 'How to Specify It!' taxonomizes properties that survive contact with real systems (round-trip, oracle, invariant, metamorphic). That taxonomy is the recipe book for differential properties between Effect execution and Lean-model execution, and his shrinking work keeps failures debuggable.

## References for Effect Lean
**Key works**
- **How to Specify It! Formal Verification for Humans** — RAMiCS (Relational and Algebraic Methods in Computer Science), LNCS 12045; also keynote at Strange Loop 2018, 2019. The definitive taxonomy of property shapes (round-trip, oracle, invariants, metamorphic/parallel properties) — the direct recipe book for writing differential properties between the Effect runtime and a Lean model.
- [QuickCheck: A Lightweight Tool for Random Testing of Haskell Programs](https://dl.acm.org/doi/10.1145/357766.351266) — ICFP, 2000. Co-authored foundational paper; the generator/property/shrink architecture to mirror in Effect Lean's test tooling.
- **Shrinking and Showing Types (with Ulf Norell, Bo Joel Svensson, Mary Sheeran)** — Haskell Symposium, 2013. Combinator-based shrinking for structured data — the pattern for shrinking generated TS/IR programs down to minimal failing compiler cases.

## Study first
1. How to Specify It! (RAMiCS 2019)
2. QuickCheck ICFP 2000
