# 001 — Alonzo Church

**Cluster:** C1 — Foundations of computation & effects
**Roster role:** λ-calculus & term model
**PRD anchors:** §22 core IR, §25 effect representation, §57 TCB

## Why this engineer
Every node of the Effect IR is a typed λ-term, and beta-eta equivalence is what Lean's definitional equality checks after translation. Church's simply typed calculus (1940) is the base term model the extractor must preserve; getting substitution and scoping right at IR level is precisely Church-style conversion discipline.

## References for Effect Lean
**Key works**
- **A set of postulates for the foundation of logic** — Annals of Mathematics, series 2, vol. 33, 1932. Origin of the (untyped) lambda calculus that every IR and term language here descends from
- **Formulation of the simple theory of types** — Journal of Symbolic Logic, vol. 5, 1940. Simply typed lambda calculus — the base term model underlying currying, Prop/Type universes, and encoding of classical reasoning
- **The Calculi of Lambda-Conversion** — Princeton University Press (Annals of Mathematics Studies 6), 1941. Canonical monograph on lambda-conversion, beta/eta equivalence — the semantics a TypeScript-to-IR extractor must preserve
