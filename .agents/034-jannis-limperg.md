# 034 — Jannis Limperg

**Cluster:** C4 — Lean 4 core, present day
**Roster role:** Aesop: automatic proof search
**PRD anchors:** §37 tactics, §34 proof obligations

## Why this engineer
Limperg's Aesop — best-effort automation over declarative rule sets with proof-term reconstruction — is the direct template for effect_invariant/effect_reduce: declare the effect calculus's rewrite rules once, let search close routine obligations, always emit checkable proof terms.

## References for Effect Lean
**Key works**
- [Aesop: A Proof Synthesizer for Lean 4](https://link.springer.com/chapter/10.1007/978-3-031-38499-8_8) — ITP 2023 (with Asta Halkjær From), 2023. THE reference for building an automatic DSL tactic: rule sets as Lean tactic scripts, best-first search with heuristics and caching, proof-term reconstruction — effect_auto would be an Aesop rule set.
- **Aesop repository and its rule-set DSL documentation** — leanprover-community/aesop. Shows the actual API for declaring custom rules, including safe/unsafe/normalization rules — directly reusable for effect_reduce rules.

**Repos & tools**
- [leanprover-community/aesop](https://github.com/leanprover-community/aesop) — Aesop is vendored into Lean core; its rule declaration API is the extension point for a custom Effect-DSL automation tactic.

## Study first
1. Aesop paper (ITP 2023)
2. aesop README + examples of custom rule sets
3. Aesop source: Aesop/Rule* modules
