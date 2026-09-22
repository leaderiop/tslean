# 067 — Mark Batty

**Cluster:** C8 — Concurrency semantics (V1+)
**Roster role:** C11 memory models
**PRD anchors:** §31 concurrency, §29 correspondence

## Why this engineer
Batty's work formalizing C11 concurrency shows how brutal real-world concurrency semantics are to pin down — the evidence-based argument for the PRD's 'no concurrency claims in the MVP' stance and for scoping any V1 claims narrowly.

## References for Effect Lean
**Key works**
- **Mathematizing C++ Concurrency** — POPL 2011 (Mark Batty, Scott Owens, Susmit Sarkar, Peter Sewell, Tjark Weber), 2011. The foundational paper turning an informal language standard's concurrency into a formal axiomatic model — the methodology Effect Lean should follow to formalize Effect's runtime guarantees before proving properties over fibers.
- **Clarifying the C11 Memory Model** — POPL 2017 (Mark Batty, Kayvan Memarian, Kyndylan Nienhuis, Jean Pichon-Pharabod, Peter Sewell), 2017. Shows how a formal model is repaired once mismatches with compilers/implementations are found — a warning that Effect Lean's concurrency semantics must be validated against the actual Effect runtime, not just made sound on paper.
- **Repairing and Mechanising the JavaScript Relaxed Memory Model** — PLDI 2019 (Conrad Watt, Andreas Rossberg, Jean Pichon-Pharabod, Mark Batty, ... (with Jeehoon Kang-related formal-model community)), 2019. Mechanized memory model for a real VM language — the pattern for mechanizing (e.g. in Lean) a fiber/memory model and connecting it to compilation, relevant to the IR→Lean bridge.
- **Mixed-Size Concurrency: ARM, POWER, C/C++11, and SC (with Flur, Sarkar, Sewell et al.)** — POPL 2017 (Susmit Sarkar, Peter Sewell group; Batty co-author line), 2017. Multi-architecture mapping of a high-level model to hardware — relevant if Effect Lean ever claims fiber-level guarantees that depend on the target runtime's memory ordering.

## Study first
1. Mathematizing C++ Concurrency (POPL 2011)
2. Clarifying the C11 Memory Model (POPL 2017)
3. Repairing and Mechanising the JavaScript Relaxed Memory Model (PLDI 2019)
