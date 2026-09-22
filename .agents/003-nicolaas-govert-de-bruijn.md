# 003 — Nicolaas Govert de Bruijn

**Cluster:** C1 — Foundations of computation & effects
**Roster role:** AUTOMATH & de Bruijn indices
**PRD anchors:** §22 IR variable representation, §57 TCB

## Why this engineer
AUTOMATH was the first system to check mathematics by machine through a tiny kernel — the architectural precedent for 'Lean kernel checks theorem' as the only trusted step (PRD §57). His nameless-indices representation (1972) is also the default answer for variable binding in the Effect IR.

## References for Effect Lean
**Key works**
- **AUTOMATH, a language for mathematics** — Les Pressecettes? — report/reprint in 'Selected Papers on Automath' (North-Holland, 1994); original Eindhoven report 1967-68, 1968. First architecture for representing proofs inside a typed lambda calculus checked by machine — the blueprint for Lean itself
- **Lambda calculus notation with nameless dummies, a tool for automatic formula manipulation** — Indagationes Mathematicae, vol. 34, 1972. De Bruijn indices — the representation any variable-binding IR must choose; Lean's own kernel is de Bruijn indexed
- **A survey of the project AUTOMATH** — Symposium on Automatic Demonstration, Lecture Notes in Mathematics 125 (Springer), 1970. Concise overview of the AUTOMATH design decisions (Palintypes, correctness criteria) that every proof assistant inherits
