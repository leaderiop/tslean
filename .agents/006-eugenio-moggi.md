# 006 — Eugenio Moggi

**Cluster:** C1 — Foundations of computation & effects
**Roster role:** computational λ-calculus / monads
**PRD anchors:** §25 effect representation, §26 services

## Why this engineer
Moggi showed computations are values of a monadic metalanguage — Effect<A,E,R> is exactly that, plus a context channel. His 1991 paper is the single most direct theoretical template for the PRD's `run : R → Result E A` model and the Bind/Map/Pure core IR.

## References for Effect Lean
**Key works**
- **Computational lambda-calculus and monads** — Proceedings of the 4th Annual Symposium on Logic in Computer Science (LICS '89), 1989. Defines the lambda-c calculus: values vs computations, an explicit let-constructor, and monads as its semantic model — the exact shape of an IR for effectful TS code
- **Notions of computation and monads** — Information and Computation, vol. 93 no. 1, 1991. The canonical journal version: partiality, nondeterminism, side-effects, exceptions, I/O, state each as a monad — a menu of how to model Effect's E channel mathematically
- **An abstract view of programming languages** — University of Edinburgh, LFCS report ECS-LFCS-90-113, 1989. Short monograph motivating typed semantics of effects; good onboarding reading
