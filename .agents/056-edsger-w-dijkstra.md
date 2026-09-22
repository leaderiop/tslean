# 056 — Edsger W. Dijkstra

**Cluster:** C7 — Program logic & specification engineering
**Roster role:** weakest preconditions; guarded commands
**PRD anchors:** §22 IR, §34 obligations

## Why this engineer
Dijkstra's wp calculus is the algorithmic contract between IR and Lean: derive `requires` from `ensures` mechanically, and each IR construct gets a wp rule. His guarded-command style also justifies the IR's normalization of if/switch into conditionals plus matches.

## References for Effect Lean
**Key works**
- **Guarded Commands, Nondeterminacy and Formal Derivation of Programs** — Communications of the ACM 18(8), 1975. Defines wp and guarded-command semantics; wp is the natural symbolic engine for deriving `requires` from an `ensures` spec and for justifying proof obligations rather than asserting them.
- **A Discipline of Programming** — Prentice Hall (book), 1976. Canonical treatment of weakest preconditions as a design method; wp of `if`/loops gives the exact decomposition rules an IR→VC translator needs.
- **Notes on Structured Programming** — in Dahl, Dijkstra, Hoare: Structured Programming, Academic Press, 1972. Why specs should lead code: shapes the spec-first culture of the requires/ensures layer.

## Study first
1. A Discipline of Programming chapters on wp
2. The 1975 CACM guarded-commands paper
