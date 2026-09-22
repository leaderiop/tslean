# 070 — Sumit Gulwani

**Cluster:** C9 — Automated reasoning & semantics-derived tooling
**Roster role:** invariant inference & synthesis
**PRD anchors:** §8 secondary goals, §34 obligations

## Why this engineer
Gulwani's invariant-inference work (SPEED et al.) is the playbook for the PRD's 'infer useful candidate invariants' goal: generate candidates automatically, let Lean verify or refute them, and fall back to human-authored invariants only when inference stalls.

## References for Effect Lean
**Key works**
- **Program Verification as Probabilistic Inference (Doublebind)** — POPL 2007 (with Podelski? — actually with M. Karr, ... check: Gulwani & Tiwari), 2007. A different lens on invariant inference (SAT-modulo-theories-based bounded inference); useful mental model for generating candidate invariants when automation stalls on an obligation.
- **SPEED: Precise and Efficient Static Analysis for Bitwise, Linear Inequalities and Relevance-Driven Analysis** — PLDI 2008 (Gulwani, Jain, Koskinen) — project SPEED, MSR, 2008. Demonstrates scalable invariant inference (join-hull approximation, relevance-driven pruning) on real drivers — the practical playbook for candidate-invariant generation before falling back to manual Lean proofs.
- [Program Synthesis Foundation and Techniques (course)](https://github.com/microsoft/prose) — University of California, Berkeley (cs294-101) / PROSE framework, 2018. Reference synthesis framework (PBE, ranking of candidate programs) — the conceptual ancestor for synthesizing Lean proof scripts from obligation shapes.
