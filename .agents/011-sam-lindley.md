# 011 — Sam Lindley

**Cluster:** C2 — Algebraic effects & handlers
**Roster role:** handlers in practice (Frank, Links)
**PRD anchors:** §26 services, §25 model

## Why this engineer
Lindley's work defines the practical programming model — deep vs shallow handlers, operation forwarding, row-typed effects — that the Lean calculus must reproduce behaviorally. Links and Frank double as sources of realistic benchmark programs for golden tests.

## References for Effect Lean
**Key works**
- **Frank (Do Be Do Be Do)** — ML Workshop 2016 (entirely fresh frank docs: JFP 2022 'Every Effect Handled'), 2016. Handler-first language design — shows what a surface language whose primary abstraction is handlers looks like; closest analogue to Effect-TS ergonomics.
- **Compiling Effect Handlers (compiling Links handlers via lift/delimit)** — MSFP 2017 (EPTCS 234), 2017. How to lower row-typed handlers to a runtime; guides the IR-to-Lean translation strategy for handlers.
- **Handlers in Action / Handling Exceptional Effects** — MSFP 2016 (EPTCS 230), 2016. Handler semantics via delimited control and shallow vs deep handlers — needed for reasoning about Effect-TS's layered (shallow-like) services in Lean.
- [Links programming language](https://github.com/links-lang/links) — github.com/links-lang/links, 2015. Live, real-world implementation of row-polymorphic effect handlers; study its type system and examples for the TS-side design.

## Study first
1. An Introduction to Algebraic Effects and Handlers (Pretnar)
2. Frank (Do Be Do Be Do)
3. Links repo tutorials
