# 064 — Ilya Sergey

**Cluster:** C8 — Concurrency semantics (V1+)
**Roster role:** mechanized concurrent program logics
**PRD anchors:** §31 concurrency, §29 Level 2

## Why this engineer
Sergey builds program logics for stateful/concurrent programs and mechanizes them (*Programs that Prove*). His layered approach shows how effect- and fiber-aware reasoning gets added on top of a sequential core without invalidating earlier proofs.

## References for Effect Lean
**Key works**
- **Programs that Prove (course/materials on mechanized program verification in Coq)** — itp-course / Programs-that-Prove lecture series (github.com/ilyasergey), 2021. The most direct engineering playbook for building a verified-program pipeline (programs + proofs, mechanized in a proof assistant) — matches Effect Lean's goal of shipping Lean proofs alongside extracted IR code.
- **Iris: Monoids and Invariants as an Orthogonal Basis for Concurrent Reasoning** — POPL 2015 (Ralf Jung, David Swasey, François Pottier, Arthur Charguéraud, Derek Dreyer, Ilya Sergey...), 2015. Ghost state + invariants as the orthogonal basis for concurrency: the pattern to follow when Effect Lean later adds shared state across fibers without changing the sequential core logic.
- **State-Dependent Representation Independence in Programs and their Proofs** — JFP / ESOP 2015 line (Sergey, Nanevski, Dreyer), 2015. Shows how effect- and state-aware reasoning is layered in a dependent logic — informs how Effect Lean's IR effect rows should map into Lean propositions about state.
- **Verdi: A Framework for Implementing and Formally Verifying Distributed Systems** — PLDI 2015 (James R. Wilcox, Doug Woos, Pavel Panchekha, Zachary Tatlock, Xi Wang, Michael D. Ernst, Thomas Anderson, Ilya Sergey...), 2015. Model of 'verified protocol, then verified implementation via fault-model refinement' — directly reusable if Effect fibers are later modeled with a crash/scheduling fault model.

**Repos & tools**
- [ilyasergey/itp-course (Programs that Prove)](https://github.com/ilyasergey/itp-course) — Coq-based curriculum proving imperative/concurrent programs — a reference for how Effect Lean's teaching/onboarding materials could look in Lean 4.

## Study first
1. Programs that Prove (itp-course)
2. Iris: Monoids and Invariants as an Orthogonal Basis for Concurrent Reasoning (POPL 2015)
3. Verdi (PLDI 2015)
