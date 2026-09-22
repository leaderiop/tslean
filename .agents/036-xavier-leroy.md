# 036 — Xavier Leroy

**Cluster:** C5 — Verified compilers & source↔model correspondence
**Roster role:** CompCert creator
**PRD anchors:** §29 correspondence, §46 differential validation

## Why this engineer
Leroy proved, pass by pass, that a real optimizing compiler preserves semantics — the archetype for proving TS→IR→Lean translations preserve meaning. His per-pass simulation + validated-transform pattern maps one-to-one onto the PRD's correspondence ladder.

## References for Effect Lean
**Key works**
- [Formal certification of a compiler back-end, or: programming a compiler with a proof assistant](https://xavierleroy.org/publi/prog-comp-cert.pdf) — POPL, 2006. Canonical verified-compiler methodology: each pass fully proved semantics-preserving or backed by a validator — the template for Effect Lean's TS→IR→Lean passes.
- [Formal verification of a realistic compiler](https://compcert.org) — Communications of the ACM 52(7), 2009. End-to-end source↔assembly correspondence for a real compiler; the architectural model Effect Lean explicitly follows.
- [A formally verified compiler back-end (extended version)](https://xavierleroy.org/publi/compcert-backend.pdf) — Journal of Automated Reasoning 43, 2009. How per-pass simulations compose into one whole-program correspondence proof — reusable for composing TS→IR and IR→Lean translation steps.
- [Coinductive big-step operational semantics (with D. de Sousa)](https://xavierleroy.org/publi/coindsem.pdf) — ESOP, 2006. Technique for giving semantics to nonterminating programs — needed when the IR semantics must cover divergent TS/Effect programs.

## Study first
1. CompCert architecture: Clight→Cminor→RTL→Asm forward simulations
2. Compositional per-pass proof structure and simulation lemma shapes
3. Validated vs fully-verified passes as a cost/assurance dial
