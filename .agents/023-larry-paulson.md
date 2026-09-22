# 023 — Larry Paulson

**Cluster:** C3 — Proof-assistant builders
**Roster role:** inductive relations & Isabelle
**PRD anchors:** §14 state transitions (Use Case D), §33.3 invariants

## Why this engineer
Paulson's inductive-definition technique is precisely how the PRD encodes payment state machines: transitions as an inductive relation, reachability proved by rule induction. His Isabelle textbooks turn that into a teachable method the proof layer can copy.

## References for Effect Lean
**Key works**
- **Isabelle: The Next 700 Theorem Provers** — Logic and Computer Science (Academic Press), 1990. The logical-framework idea: one kernel, many object logics — informs how to layer Effect IR semantics on Lean's kernel rather than baking them in.
- **The Inductive Approach to Reasoning about Cryptographic Protocols (with inductive definitions in Isabelle/HOL line, e.g. 'Mechanizing Proofs of Security Protocols')** — J. Computer Security / various, 1998. His inductive-relations method is the standard way to model state machines and authorization as inductive predicates — exactly what Effect Lean proves.
- **ML for the Working Programmer (2nd ed.)** — Cambridge University Press, 1996. Background on ML-style evaluation and pattern matching — useful for writing the translator's term-manipulation code.
