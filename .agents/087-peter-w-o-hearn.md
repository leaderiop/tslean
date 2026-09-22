# 087 — Peter W. O'Hearn

**Cluster:** C11 — Testing, differential validation & review
**Roster role:** separation logic; Infer at scale
**PRD anchors:** §34 obligations, §49 PBT

## Why this engineer
O'Hearn co-invented separation logic and then deployed it at Facebook scale — the existence proof that formal reasoning reaches production codebases when framed as tooling. His compositionality arguments underpin how per-function obligations combine into whole-workflow guarantees.

## References for Effect Lean
**Key works**
- [Separation Logic: A Logic for Shared Mutable Data Structures (with Hongseok Yang)](https://ieeexplore.ieee.org/document/1041555) — LICS, 2001. The foundational paper for local reasoning about mutation — the semantic backbone for proving state-machine invariants on Effect's mutable runtime state.
- [Compositional Shape Analysis by Means of Bi-Abduction (with Calcagno, Distefano, Yang)](https://dl.acm.org/doi/10.1145/1480881.1480917) — POPL, 2009. How to make proof-style analysis compositional and scalable — the key scalability trick if Effect Lean wants per-function verification instead of whole-program proof.
- [Scaling Static Analyses at Facebook (with Dino Distefano, Francesco Logozzo, Josh Berdine et al.)](https://cacm.acm.org/research/scaling-static-analyses-at-facebook/) — Communications of the ACM, 2019. The definitive account of running a verifier in front of thousands of developers: signal quality, bug reporting UX, and CI gating — the blueprint for Effect Lean's adoption and human-review gates.

## Study first
1. Separation Logic: A Logic for Shared Mutable Data Structures (LICS 2001)
2. Scaling Static Analyses at Facebook (CACM 2019)
