# 019 — Christine Paulin-Mohring

**Cluster:** C3 — Proof-assistant builders
**Roster role:** Coq kernel & inductive definitions
**PRD anchors:** §25 inductives, §57 TCB

## Why this engineer
Paulin-Mohring's inductive definitions are the machinery behind the generated `Result`, `Cause`, and transition-relation types. Her coqchk work — an independent checker re-verifying proofs — is the model for re-checking generated Lean artifacts in CI with minimal trust.

## References for Effect Lean
**Key works**
- **Coq'Art: The Coq Proof Assistant Reference Toolkit (Yves Bertot, Christine Paulin-Mohring)** — Springer, 2004. The canonical Coq book; its treatment of induction, dependent types, and proof scripting transfers directly to structuring generated Lean proofs.
- **Definitional Proof-Irrelevance without K (with Gaëtan Gilbert, Olivier Hermant)** — JAR / ITP-era work, 2015. Shows how kernel features evolve safely — relevant to deciding which Lean axioms your generated code may use.
- **The Coq Proof Assistant (project; kernel design and the coqchk independent checker)** — coq.inria.fr, 1989. coqchk is the model for 'verify emitted proofs with an independent tiny checker' — directly applicable to validating machine-generated Lean/proof artifacts.
