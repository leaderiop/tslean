# 066 — Aaron Turon

**Cluster:** C8 — Concurrency semantics (V1+)
**Roster role:** async/await semantics; structured concurrency
**PRD anchors:** §31 concurrency, §25 model

## Why this engineer
Turon co-authored the formal semantics of Rust's async/await and built its work-stealing runtime — the nearest industrial analog to formalizing Effect fibers. His papers define what 'structured concurrency' means precisely enough to put in a spec.

## References for Effect Lean
**Key works**
- **Rust: from POPL to practice (keynote)** — POPL 2023, 2023. The definitive account of how formal ownership/type-system ideas were landed in a production language with async/fibers — the reference narrative for Effect Lean shipping research-grade semantics into the Effect ecosystem.
- **RustBelt / ecosystem line — 'RustBelt: Securing the Foundations of the Rust Programming Language' and RustBelt's treatment of send/sync data-race freedom** — POPL 2017 (Jung, Jourdan, Krebbers, Dreyer; builds on Turon's CaReSL-style logic for concurrent libraries), 2017. RustBelt formally justifies exactly the abstractions Turon shipped (channels, atomics) — a direct map for what a fiber-aware Effect Lean proof layer must cover for Effect's runtime queue/channel primitives.
- **CaReSL-style higher-order concurrent separation logic — 'Unifying Refinement and Hoare-Style Reasoning in a Logic for Higher-Order Concurrency' (Turon, Dreyer et al.)** — ICFP 2013 (Turon, Thibaud Guichon-...) / 'Logic-Agnostic Abstract Concurrent Stencils' ICFP 2013; POPL 2013 refinement paper, 2013. Turon's program-logic work on concurrent libraries (queues, stacks) is the direct precursor of Iris; it defines the proof obligations a semantics for Effect fibers would inherit (linearizability, interference).
- **crossbeam and Rust futures/async-await (zero-cost futures RFC line, 2016–2019)** — aturon.github.io blog; Rust RFCs; github.com/crossbeam-rs/crossbeam, 2016. The engineering reality of structured async (task spawning, scoped threads, cancellation) that any Effect fiber semantics must be able to state — the requirements document, in code, for the future concurrency layer.

**Repos & tools**
- [crossbeam-rs/crossbeam](https://github.com/crossbeam-rs/crossbeam) — Reference concurrent library (scoped threads, channels, epoch GC) whose verified analogs define the target for a future Effect fiber proof layer.

## Study first
1. Rust: from POPL to practice (POPL 2023 keynote)
2. RustBelt (POPL 2017) — especially Send/Sync and concurrency soundness
3. crossbeam's scoped-threads/epoch design docs
