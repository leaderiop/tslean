# 021 — Benjamin Werner

**Cluster:** C3 — Proof-assistant builders
**Roster role:** kernel soundness at scale
**PRD anchors:** §36 LB-001, §57 TCB

## Why this engineer
Werner's work on Coq's kernel and extraction shows how a checker stays sound while absorbing decades of features — the reference discipline for deciding what generated Lean may rely on. Extraction-from-proofs is also a precedent for IR→Lean with preserved guarantees.

## References for Effect Lean
**Key works**
- **On the Strength of Proof-Irrelevant Type Theories** — Logical Methods in Computer Science, 2008. Defines when proof terms can be erased — the same reasoning Lean's proofs-are-erased codegen and your IR rely on.
- **Sets in Types, Types in Sets** — Theoretical Computer Science, 1997. Clarifies expressiveness limits of kernel type theories — helps set realistic expectations for what invariants are provable.
- **Coq kernel development (Calculus of Inductive Constructions implementation)** — coq.inria.fr, 1990. Reference architecture for a proof kernel that supports inductives, universes, and extraction — a mirror for auditing Lean's kernel assumptions.
