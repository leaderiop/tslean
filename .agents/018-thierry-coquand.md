# 018 — Thierry Coquand

**Cluster:** C3 — Proof-assistant builders
**Roster role:** Calculus of Constructions
**PRD anchors:** §24 types, §57 TCB

## Why this engineer
Coquand designed the type theory Lean's kernel descends from; knowing what the kernel does and does not trust decides which axioms generated code may use. His inductive-types work underwrites every `inductive Result`/state-machine encoding in the backend.

## References for Effect Lean
**Key works**
- **The Calculus of Constructions (with Gérard Huet)** — Information and Computation, 1988. Origin of the dependent-type kernel that Coq, Lean, and Agda descend from; essential background for trusting the Lean elaborator.
- **Inductively defined types in type theory** — Logical Foundations of Computer Science (Springer LNCS), 1988. Basis for inductive types — the mechanism generated Lean models will lean on for state machines and algebraic data.
- **Type Theory and the Univalence Axiom (lecture series / HoTT work with others, e.g. 'On the Homotopy-Theoretic Foundations of Mathematics' talks)** — Various (HoTT community), 2012. Understanding of how axioms live outside the kernel — good mental model for keeping the trusted base minimal.
