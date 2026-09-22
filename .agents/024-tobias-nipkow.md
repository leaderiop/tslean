# 024 — Tobias Nipkow

**Cluster:** C3 — Proof-assistant builders
**Roster role:** Isabelle/HOL program verification
**PRD anchors:** §29 correspondence, §33.3 invariants

## Why this engineer
Nipkow's *Concrete Semantics* is the best end-to-end template for 'operational semantics + machine-checked program properties' — semantics of a small language, then proofs about it. Effect Lean's Level-2 semantics work (§29) is this book's exercise list in a TS dialect.

## References for Effect Lean
**Key works**
- **Concrete Semantics: With Proofs, Isabelle/HOL (Tobias Nipkow, Gerwin Klein)** — Springer (free PDF at concrete-semantics.org), 2014. The definitive hands-on book for modeling languages, compilers, and program semantics in a proof assistant — the closest analog to Effect Lean's IR-semantics work.
- **Isabelle/HOL: A Proof Assistant for Higher-Order Logic (Nipkow, Paulson, Wenzel)** — Springer LNCS 2283, 2002. Tutorial showing how a large verified ecosystem is structured on one kernel — a blueprint for organizing generated Lean models.
- **A Formalized Programming Language with Inductive Definitions (in 'Isabelle inductive definitions' line, e.g. 'Winskel-style IMP formalizations')** — TUM / Isabelle AFP entries, 1990. Show the canonical inductive-definition style for language semantics, reusable for defining the Effect IR's operational semantics in Lean.
