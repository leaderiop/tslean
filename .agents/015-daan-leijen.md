# 015 — Daan Leijen

**Cluster:** C2 — Algebraic effects & handlers
**Roster role:** production algebraic-effects language (Koka)
**PRD anchors:** §25 model, §31 concurrency

## Why this engineer
Leijen shipped the closest existing language to the formal model: algebraic effects with rows, plus structured async without colored functions. Koka's design notes on effect rows and its handled-async semantics are the practical sanity check for the PRD's sequential-then-concurrent roadmap.

## References for Effect Lean
**Key works**
- [Koka: Programming with Row Polymorphic Effect Types](https://koka-lang.github.io/koka/doc/kokafull.pdf) — MSFP 2014 (EPTCS 153); earlier 'Extensible records with scoped labels' (TFP 2005), 2014. Defines explicit, inferred effect rows on function types — the direct model for attaching typed effect requirements to Effect-TS service signatures in Lean.
- **Type Directed Compilation of Row-Typed Algebraic Effects (Koka v2 evidence passing)** — ICFP 2017 (PACMPL 1), 2017. Shows handlers compiled to evidence-passing functions — a template for lowering Effect-TS layer stacks to a first-order Lean representation.
- [Koka language repository](https://github.com/koka-lang/koka) — github.com/koka-lang/koka, 2012. Production-quality implementation: effect inference, handlers, syntax — best living example of the TS-side design space Effect Lean targets.

## Study first
1. Type Directed Compilation of Row-Typed Algebraic Effects (ICFP 2017)
2. Koka repo docs/tour
