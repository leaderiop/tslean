# 012 — Ohad Kammar

**Cluster:** C2 — Algebraic effects & handlers
**Roster role:** semantics of scoped effects
**PRD anchors:** §15 resource lifecycle, §26 services

## Why this engineer
Kammar's work on scoped/handled effects (Hank) addresses effects with dynamic extent — the formal counterpart of Effect's `acquireUseRelease` scopes and Layer-provide regions. This is the theory the resource-lifecycle proofs (Use Case E) stand on.

## References for Effect Lean
**Key works**
- **Hank: Attempting a mechanized formalization of scoped effects and handlers** — Haskell Symposium 2018 / JFP; earlier 'Scoped effects and handlers' drafts (POPL 2019-related), 2018. Scoped effect handlers generalize algebraic handlers to higher-order operations — relevant to Effect-TS's provision/scoping semantics (scoped resource lifetimes, layers).
- **Semantics for effect handlers (with Kammar's thesis: Hennessy-style denotational semantics for handlers)** — PhD thesis, University of Edinburgh, 2014 ('Algebraic foundations for effect-dependent optimisations'), 2014. Rigorous denotational account of handlers as effect-theory morphisms — a blueprint for how to give your Lean IR a compositional semantics.
- **A Relational Program Logic for Effects and Handlers / Modular reasoning with handlers (Kammar, Wu, collaborators)** — POPL/ESOP lines 2017–2021, 2019. Program-logics built on handlers — directly transferable to proving service invariants (money conservation, idempotency) at handler boundaries.

## Study first
1. Kammar's Edinburgh PhD thesis (2014)
2. Hank paper (Haskell 2018)
3. Plotkin–Pretnar LMCS 2013 extension
