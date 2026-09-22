# 088 — Hongseok Yang

**Cluster:** C11 — Testing, differential validation & review
**Roster role:** separation logic theory
**PRD anchors:** §34 soundness, §29 correspondence

## Why this engineer
Yang's theoretical work (with O'Hearn, Ishtiaq) established the soundness machinery behind separation logic. Effect Lean's Spec/Proof layer inherits the same burden: every obligation pattern the compiler emits needs a soundness argument, not just an implementation.

## References for Effect Lean
**Key works**
- [Separation Logic: A Logic for Shared Mutable Data Structures (with Peter O'Hearn)](https://ieeexplore.ieee.org/document/1041555) — LICS, 2001. Definitive theory paper for separation logic — the formal foundation for heap/mutation reasoning in any Lean-encoded Effect runtime model.
- [Compositional Shape Analysis by Means of Bi-Abduction (with Calcagno, Distefano, O'Hearn)](https://dl.acm.org/doi/10.1145/1480881.1480917) — POPL, 2009. Compositional, per-procedure analysis with inferred pre/post specs — the pattern for modular verification of Effect applications translated to Lean.
- [Local Reasoning about Programs that Alter Data Structures (with Peter O'Hearn)](https://link.springer.com/chapter/10.1007/3-540-44802-0_1) — CSL, 2001. The original local-reasoning/framing insight — underlies how Lean-side proofs stay modular under Effect's runtime state updates.

## Study first
1. Separation Logic: A Logic for Shared Mutable Data Structures (LICS 2001)
