# 058 — Leslie Lamport

**Cluster:** C7 — Program logic & specification engineering
**Roster role:** TLA+; invariants & temporal specs
**PRD anchors:** §32 specs, §33.3 state invariants

## Why this engineer
Lamport's discipline — specify the state space and the invariant first, then reason about behavior — is exactly the workflow for the payment state machine and ledger-conservation cases. *Specifying Systems* also shows how to keep temporal claims (V1+ concurrency) honest rather than decorative.

## References for Effect Lean
**Key works**
- [Specifying Systems](https://lamport.azurewebsites.net/tla/book.html) — Addison-Wesley (book), 2002. The complete TLA+ method: state variables, invariants, actions, stuttering-invariance, refinement. The best single guide for Effect Lean's state-machine invariants and transition-level specs.
- **The Temporal Logic of Actions** — ACM Transactions on Programming Languages and Systems (TOPLAS) 16(3), 1994. Shows how safety/liveness claims reduce to predicates over states and actions — the template for expressing idempotency/state-machine obligations as first-class obligations in the IR.
- **Computation and State Machines** — widely circulated technical essay, 1998. Argues that computation = sequence of states under an actions relation — the right ontological stance for IR state machines.

**Repos & tools**
- [tlaplus (tla2tools, TLC, PlusCal)](https://github.com/tlaplus) — Reference tooling ecosystem: how specs, checkers, and provers coexist — informs Effect Lean's tooling split.

## Study first
1. Specifying Systems ch. 1–8 and the invariants/refinement chapters
2. The Temporal Logic of Actions (TOPLAS 1994)
