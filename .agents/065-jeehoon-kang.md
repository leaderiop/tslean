# 065 — Jeehoon Kang

**Cluster:** C8 — Concurrency semantics (V1+)
**Roster role:** concurrent verification & memory models
**PRD anchors:** §31 concurrency

## Why this engineer
Kang's CERTI and memory-model work mark the current frontier of machine-checked concurrency reasoning — the reference for how far a future Effect fiber semantics could go, and what scheduling assumptions would need to be explicit about.

## References for Effect Lean
**Key works**
- **Certified Concurrent Abstraction Layers (the CERT line)** — OOPSLA/PACMPL 2023 (Jaehwan Lee, Hoyoung Lee, Jeongbong Seo, Janggun Lee, Jaemin Choi, Jaeyong Yoo, Jeehoon Kang), 2023. Engineered, machine-checked framework for verifying concurrent OS-drivers layer by layer — the strongest existing demonstration that concurrent program verification can be industrial-scale; its layered-refinement architecture is a blueprint for adding a concurrency semantics to Effect Lean's IR.
- **Repairing and Mechanising the JavaScript Relaxed Memory Model (with Conrad Watt, Soham Chakraborty, Jean Pichon-Pharabod, Peter Sewell) — companion line: 'Clarifying the C11 Memory Model' and 'A Promising Semantics for Relaxed-Memory Concurrency'** — POPL 2017 / PLDI 2017, 2017. How to *fix and mechanize* a real language's memory model found in the wild — precedent for formally pinning down what Effect's own execution/fiber memory model should be before proving anything about it.
- **RustBelt: Securing the Foundations of the Rust Programming Language** — POPL 2017 (Ralf Jung, Jacques-Henri Jourdan, Robbert Krebbers, Derek Dreyer; Kang-adjacent Iris ecosystem), 2017. Demonstrates certifying a systems language's core library against an axiomatic concurrency model using Iris — the closest analog to certifying Effect's runtime primitives (queues, channels, cancellation) against a fiber semantics.
- **Crellvm: Verified Credible Compilation for LLVM** — PLDI 2018, 2018. Verified-compilation scaffolding in a real toolchain — informs how Effect Lean's IR→Lean translation can be certified against the compiler's own semantics.

**Repos & tools**
- [CERT/CERTI (KAIST Software Foundations Lab)](https://github.com/KAIST-sf/certi) — Machine-checked concurrent verification framework (Iris/Rocq); the concrete reference architecture if Effect Lean later grows a fiber-aware proof layer.

## Study first
1. Certified Concurrent Abstraction Layers (OOPSLA 2023) and the CERTI repo
2. RustBelt (POPL 2017)
3. A Promising Semantics for Relaxed-Memory Concurrency (PLDI 2017)
