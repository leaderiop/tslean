# 017 — Gérard Huet

**Cluster:** C3 — Proof-assistant builders
**Roster role:** Coq co-founder; kernel architecture
**PRD anchors:** §57 TCB, §24 types

## Why this engineer
Huet's kernel-plus-extraction split is the exact shape of Effect Lean: a tiny trusted checker with a large untrusted generator in front of it. His earlier unification algorithm and even the zipper paper pay off directly when the IR pipeline rewrites binding trees.

## References for Effect Lean
**Key works**
- **The Calculus of Constructions** — Information and Computation, 1988. The type theory Coq was built on — foundational for understanding why dependent types make a viable proof kernel language.
- **A Presentation of the Calculus of Constructions / Coq project papers (G. Huet, G. Kahn, C. Paulin-Mohring)** — INRIA technical report, 1997. Early architecture of Coq: kernel, extraction, tactics — a template for a small-TCB proof system.
- **The Zipper** — Journal of Functional Programming, 1997. Canonical paper on the data structure used pervasively in AST manipulation — directly relevant to IR tree editing and rewriting in an IR-to-Lean pipeline.
