# 014 — Daniel Hillerström

**Cluster:** C2 — Algebraic effects & handlers
**Roster role:** row-polymorphic effect handlers
**PRD anchors:** §24 types, §26 services

## Why this engineer
Hillerström compiled row-typed handlers in Links to real runtimes — the reference for how Effect's requirements rows lower to a concrete environment record and back. His papers are the translation manual between Effect-style rows and machine-checkable encodings.

## References for Effect Lean
**Key works**
- **Foundations for Programming and Implementing Effect Handlers** — PhD thesis, University of Edinburgh, 2020, 2020. Comprehensive, self-contained treatment: row-polymorphic handler calculus, type inference, and compilation — the most complete single document for an engineer building a handler IR.
- **Lightweight Effect Handlers in Links (libra)** — MSFP 2020 (EPTCS 317), 2020. Practical syntax and row types for user-defined effects — informs the surface-facing side of Effect Lean and how to type Effect-TS tags/services.
- **Row Types as an Extensible Record Alternative (with Sam Lindley:extensible denotational effect theories, modular datatypes)** — MSFP 2017; also 'Abstract types can be first-class effect handlers' (ECOOP 2019), 2017. Shows how to keep effect signatures abstract/modular — crucial for composing Lean proofs across Effect-TS layers without exposing internals.

## Study first
1. Hillerström PhD thesis (2020)
2. Lightweight Effect Handlers in Links (MSFP 2020)
