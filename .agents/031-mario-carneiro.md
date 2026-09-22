# 031 — Mario Carneiro

**Cluster:** C4 — Lean 4 core, present day
**Roster role:** metaprogramming & kernel-level soundness
**PRD anchors:** §57 TCB, §37 tactics

## Why this engineer
Carneiro did kernel hacking, mathlib-scale metaprogramming, and full semantics formalizations in Lean — including the discipline of keeping metaprograms from breaking soundness. He is the guardrail for what the generated tactic DSL is allowed to do.

## References for Effect Lean
**Key works**
- [The Lean Mathematical Library](https://arxiv.org/abs/1910.03040) — CPP 2020, 2020. Describes mathlib's structure and conventions (co-authored by the mathlib committee incl. Carneiro-era governance) — the community conventions Effect Lean's Lean artifacts should follow.
- **Metaprogramming in Lean 3 / mathlib tactic suite (e.g., ring, norm_num lineage)** — leanprover-community repositories. Carneiro wrote/mentored key computational tactics (norm_num, ring heritage) whose evaluate-then-reflect design is exactly the effect_reduce pattern: compute on literals, produce proof terms.
- **Interoperability work: Lean-to-HOL/Coq translations and ITP tooling talks** — Lean workshops / Lean Together talks. Directly relevant to translating between an IR and a proof assistant's term language.

**Repos & tools**
- [leanprover-community/mathlib (mathlib4)](https://github.com/leanprover-community/mathlib4) — Carneiro's tactical designs (norm_num and friends) live here; the community conventions are the house style.

## Study first
1. mathlib4 Mathlib/Tactic/NormNum
2. The Lean Mathematical Library (CPP 2020)
