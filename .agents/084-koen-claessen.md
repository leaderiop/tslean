# 084 — Koen Claessen

**Cluster:** C11 — Testing, differential validation & review
**Roster role:** QuickCheck co-creator
**PRD anchors:** §49 PBT, §46 differential testing

## Why this engineer
Claessen's generator/property/shrink architecture is the pattern for testing the TS→IR→Lean pipeline itself: generate random (valid) Effect programs, use the Lean model as oracle, shrink failures to minimal reproducers. Also defined state-machine PBT — the template for testing the Effect runtime's fiber behavior later.

## References for Effect Lean
**Key works**
- [QuickCheck: A Lightweight Tool for Random Testing of Haskell Programs](https://dl.acm.org/doi/10.1145/357766.351266) — ICFP, 2000. The founding PBT paper: generators + properties + minimal counterexamples — the pattern Effect Lean should copy for property-based testing of its own compiler passes.
- [Testing Monadic Code with QuickCheck](https://dl.acm.org/doi/10.1145/581690.581698) — ACM SIGPLAN Haskell Workshop, 2002. Shows how to test effectful/monadic code with pre- and post-conditions — directly relevant to testing the Effect runtime against Lean models.
- [Finding Race Conditions in Erlang with QuickCheck and PULSE](https://dl.acm.org/doi/10.1145/1596550.1596563) — ICFP (also APLAS 2009 companion), 2009. State-machine/model-based testing with a scheduling oracle — the template for differential/model-based testing of Effect's concurrency runtime.

## Study first
1. QuickCheck ICFP 2000
2. Testing Monadic Code with QuickCheck (Haskell Workshop 2002)
