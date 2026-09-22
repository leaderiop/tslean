# 052 — Peter Müller

**Cluster:** C6 — Rust-verification precedents (Aeneas lineage)
**Roster role:** ownership types & modular verification
**PRD anchors:** §27 contracts, §55 boundaries

## Why this engineer
Müller's modular verification methodology (ownership, permissions) defines how to state contracts about state a function does not own — the theory under the PRD's service contracts for Database/PaymentGateway. Prusti's spec syntax is a UX benchmark for `spec({...})`.

## References for Effect Lean
**Key works**
- **Modular Specification and Verification of Object-Oriented Programs** — Springer, LNCS 2262 (from 2001/2002 PhD thesis, FernUniversität Hagen), 2002. Foundational monograph on ownership-based modular verification — the intellectual basis for reasoning about aliasing/mutation with contracts.
- **Leveraging Rust Types for Modular Specification and Verification** — OOPSLA 2019, 2019. Co-authored; shows his ownership/modularity framework realized on a modern language.
