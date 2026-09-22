# 069 — Clark Barrett

**Cluster:** C9 — Automated reasoning & semantics-derived tooling
**Roster role:** SMT-LIB; CVC lineage
**PRD anchors:** §37 tactics, §46 differential validation

## Why this engineer
Barrett's theory-combination work and SMT-LIB give a stable exchange format: dump proof obligations as SMT queries, differentially test Lean-side automation against Z3/CVC5, and keep the kernel as the final authority on any result admitted.

## References for Effect Lean
**Key works**
- **Checking Validity of Quantifier-Free Formulas in Combinations of First-Order Theories** — PhD thesis, Stanford; earlier paper w/ Dill & Levitt in Formal Methods in Systems Design (2001), 2001. The 'shallow theory combination' variant (agreement via shared constants) — relevant when Effect Lean must decide mixed int/string/reference obligations.
- [CVC4: A Tool for SMT](https://github.com/CVC4/CVC4) — TACAS 2011 (with Barrett, Conway, Deters, et al.), 2011. Engineering reference for a production solver architecture (rewriting engine, theory interfaces, decision procedure APIs) that a TS→Lean toolchain could either target or mimic.
- [The SMT-LIB Standard, Version 2.x](http://smt-lib.org/) — smt-lib.org, ongoing (with Pascal Fontaine, Leonardo de Moura, et al.), 2015. Canonical IR/benchmark language for SMT queries; a natural exchange format for dumping Effect Lean's obligations and differential-testing against Z3/CVC5.
