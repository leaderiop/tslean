# 030 — Wojciech Nawrocki

**Cluster:** C4 — Lean 4 core, present day
**Roster role:** tactic framework & widgets
**PRD anchors:** §37 tactics, §39 diagnostics

## Why this engineer
Nawrocki built Lean's tactic framework and editor widgets — the substrate for surfacing proof goals, obligations, and source links in an IDE. The PRD's proof-goal inspection feature is a widget problem and he is the reference.

## References for Effect Lean
**Key works**
- [An Extensible User Interface for Lean 4](https://link.springer.com/chapter/10.1007/978-3-031-38499-8_6) — ITP 2023, 2023. Defines the user-widget architecture: React components invoking Lean metaprograms — exactly how an Effect IR visualizer/explorer would be built.
- **Reasoning about games via the probabilistic relational Hoare logic in Lean (aLeAN/dsl work on probabilistic programs)** — CMU PhD research / papers on formalizing probabilistic programs in Lean. Demonstrates embedding a DSL with a tactic layer in Lean 4 — the closest academic analog to Effect Lean's approach.
- **RRR (Repository, Readme, Rationale) — 'chasm' metaprogramming tutorial** — github.com/leanprover-community/lean4-meta (lean4-meta seminar). Nawrocki's Lean 4 metaprogramming seminar materials are among the best practical teaching resources for elaborator/tactic code.

**Repos & tools**
- [leanprover-community/ProofWidgets4](https://github.com/leanprover-community/ProofWidgets4) — Toolkit for Lean 4 user widgets; use it to render Effect IR graphs/goal states in the Infoview.
- [Vtec234 (GitHub profile)](https://github.com/Vtec234) — Source for his repos: chasm, aLeAN, pq-trees, etc.

## Study first
1. An Extensible User Interface for Lean 4 (ITP 2023)
2. ProofWidgets4 examples
3. lean4-meta seminar recordings
