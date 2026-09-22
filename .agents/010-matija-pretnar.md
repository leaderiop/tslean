# 010 — Matija Pretnar

**Cluster:** C2 — Algebraic effects & handlers
**Roster role:** co-inventor of algebraic effects & handlers
**PRD anchors:** §25 effect representation, §27 contracts

## Why this engineer
Plotkin–Pretnar handlers are the semantic substrate the Effect runtime abstracts: operations, handler semantics, and the equational laws the Lean IR must carry to reason about catch/finally. The 2015 MFPS tutorial is the fastest rigorous onboarding for the semantics workstream.

## References for Effect Lean
**Key works**
- [Handlers of Algebraic Effects](https://doi.org/10.2168/LMCS-9(4:45)2009) — ESOP 2009 (LNCS 5502); extended version LMCS 9(4), 2009. The founding paper: effect operations, handler semantics, and the handling calculus — the exact formal object Effect Lean's IR should mirror.
- [An Introduction to Algebraic Effects and Handlers](https://doi.org/10.1016/j.entcs.2015.12.009) — MFPS 2015 invited tutorial, ENTCS 319, 2015. Best self-contained tutorial; the fastest rigorous onboarding to operations/handlers for an engineer writing a Lean formalization.
- **Logic of Algebraic Effects** — LICS 2008; extended LMCS, 2008. Handler/effect theories as law theories with equations — directly informs what equational lemmas your Lean IR must carry and prove.
- [Eff (programming language)](https://github.com/matijapretnar/eff) — github.com/matijapretnar/eff, 2011. Reference implementation of an ML-style language with algebraic effects/handlers; a design template for the TS-side effect syntax.

## Study first
1. An Introduction to Algebraic Effects and Handlers (MFPS 2015)
2. Handlers of Algebraic Effects (ESOP 2009)
3. Eff language repo + tutorial examples
