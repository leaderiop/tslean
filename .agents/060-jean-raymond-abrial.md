# 060 — Jean-Raymond Abrial

**Cluster:** C7 — Program logic & specification engineering
**Roster role:** B-Method / Event-B: refinement + state machines
**PRD anchors:** §14 state transitions, §33.3 invariants

## Why this engineer
Abrial formalized exactly the PRD's Use Case D discipline: machines with invariants, events with guards, and proofs that every reachable state preserves the invariant. Event-B is also the best model for 'generate obligations, prove by tactic, report per-event status'.

## References for Effect Lean
**Key works**
- **The B-Book: Assigning Programs to Meanings** — Cambridge University Press (book, with J.-R. Abrial as sole author), 1996. Complete definition of B: generalized substitutions, invariants, and the calculus of proof obligations.
- **Modeling in Event-B: System and Software Engineering** — Cambridge University Press (book), 2010. The Event-B method: machines, contexts, events, invariants, gluing refinement — the most complete published recipe for state machines + invariants + obligations, directly reusable for Effect Lean.
- **Rodin: an Open Toolset for Modelling and Reasoning in Event-B** — International Journal on Software Tools for Technology Transfer (STTT) 12, 2010. How the method was engineered into a tool with automatic obligation discharge — a design reference for Effect Lean's toolchain.

**Repos & tools**
- [Event-B / Rodin official site](https://www.event-b.org) — Official project portal (Rodin platform downloads, tutorials); wiki at wiki.event-b.org (verified).

## Study first
1. Modeling in Event-B (2010) — ch. 1–5 and the refinement chapters
2. Rodin STTT paper for tooling structure
