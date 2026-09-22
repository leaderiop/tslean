# 062 — Aleksandar Nanevski

**Cluster:** C7 — Program logic & specification engineering
**Roster role:** Hoare Type Theory
**PRD anchors:** §25 model, §27 contracts

## Why this engineer
Nanevski's HTT puts Hoare-style specs inside a dependently typed state monad — the theoretically correct version of `Effect Env E A` with contracts attached to computations. It is the direct academic foundation for the Lean backend's service/effect encoding.

## References for Effect Lean
**Key works**
- **Hoare Type Theory, Polymorphism and Separation** — International Conference on Functional Programming (ICFP 2005) and extended journal version, Information and Computation 207 (2009) — see also 'Polymorphism and separation in Hoare Type Theory', ICFP 2006, 2005. Founding HTT papers: monadic Hoare triples as types, pre/post in the logic, and separation — the model for a `spec`-typed effect in Lean.
- **Ynot: Dependent Types for Divisible Computations (with Ruy Ley-Wild)** — ICFP 2008 (Interactive proofs / Coq implementation), 2008. Shows the tactic-based interactive workflow for discharging HTT obligations inside a proof assistant — directly transferable to Lean tactics.
- **Dependently Typed Functional Programs and their Proofs** — book (with Mauricio Ayala-Rincón), available via Lean community / ISBN 978-1-009-40252-9, 2023. Modern hands-on introduction to proving program properties in dependent type theory; good on-ramp for engineers new to Lean proofs.

**Repos & tools**
- [imdea-software/htt](https://github.com/imdea-software/htt) — Mechanized HTT in Coq — a working implementation of spec-in-type-theory to mine for design decisions (weakest/strongest framing, invariants, fractional permissions).

## Study first
1. HTT ICFP 2005 + ICFP 2006 separation paper
2. Ynot (ICFP 2008) for tactic workflow
3. htt repo README + examples
