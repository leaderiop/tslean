# 072 — Daejun Park

**Cluster:** C9 — Automated reasoning & semantics-derived tooling
**Roster role:** K-JavaScript executable semantics
**PRD anchors:** §46 differential testing, §47 golden tests

## Why this engineer
Park built the largest executable semantics of real JavaScript — the concrete precedent for a machine-executable TS-subset semantics used as the oracle in differential testing against both the Effect runtime and the Lean model.

## References for Effect Lean
**Key works**
- [KJS: A Complete Formal Semantics of JavaScript](https://dl.acm.org/doi/10.1145/2737924.2737991) — PLDI 2015 (Park, Ștefănescu, Roșu), 2015. THE precedent for Effect Lean's differential-testing oracle: an executable semantics validated against 2,782 ECMAScript core tests — same playbook for validating a TS/Effect semantics against TS test262.
- [I4: Incremental Inference of Inductive Invariants for Verification of Distributed Protocols](https://dl.acm.org/doi/10.1145/3477132.3483563) — SOSP 2021 (Park, Kothari, Madhusudan, Saha), 2021. Recent, practical invariant inference over transition systems using CEGIS + SMT — directly applicable to inferring invariants for Effect state-machine/actor obligations.
- **A Formal Verification Tool for the Ethereum Virtual Machine** — NFM 2018 (Hildenbrandt et al., incl. Park), 2018. Shows the full pipeline from an executable K semantics to per-contract proof obligations and counterexamples — the closest existing analogue to Effect Lean's end-to-end goal.
