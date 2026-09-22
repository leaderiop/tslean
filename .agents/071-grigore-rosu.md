# 071 — Grigore Roșu

**Cluster:** C9 — Automated reasoning & semantics-derived tooling
**Roster role:** K framework: semantics → tools
**PRD anchors:** §29 Level 2, §46 differential validation

## Why this engineer
Roșu demonstrated that one operational semantics can yield an interpreter, a verifier, and a model checker — the engineering form of PRD §29 Level 2. His semantics-derived-tooling philosophy is the alternative to hand-writing each tool separately.

## References for Effect Lean
**Key works**
- [An Overview of the K Semantic Framework](https://kframework.org/) — Journal of Logic and Algebraic Programming 79(6), 2012. Definitive description of K's design: definitional semantics from which parsers, interpreters, and provers are all generated — the exact architectural pattern Effect Lean's TS semantics layer imitates.
- **All-Path Reachability Logic** — RTA 2014 (Roșu, Ștefănescu, Ciobâcă, Moore). The proof system underlying K's reachability prover; direct precedent for how Effect Lean would discharge 'no stuck states / money conserved' obligations over an operational semantics.
- **Matching Logic** — RTA 2015 (and Extended Journal version, LICS/JLAP lineage). The logic K's reachability proofs reduce to; its pattern-based specification style maps well to Lean's simp/omega-friendly normal forms for state predicates.
- [K Framework](https://github.com/runtimeverification) — official project. The active org hosting K, matching-logic provers, and language-semantics repos (javascript-semantics, evm-semantics, k) — reference implementations to mine for semantics-to-proof-obligation pipelines.
