# 033 — Anne Baanen

**Cluster:** C4 — Lean 4 core, present day
**Roster role:** Lean FRO; mathlib maintenance engineering
**PRD anchors:** §36 LB-006, §52 reproducibility

## Why this engineer
Baanen works on keeping large Lean codebases building and evolving — exactly the failure mode of generated proof trees when upstream changes. Her porting/maintenance discipline informs how Generated/ and Proof/ trees stay separately compilable (LB-005/006).

## References for Effect Lean
**Key works**
- **Counting to Ten and Doubling It: Transfinite Ordinals in Lean's Type Theory** — ITP 2022, 2022. Baanen's design-pattern paper for encoding complex mathematical structures in Lean — good case study in designing Lean APIs (fintype of ordinals) the way Effect Lean must design its IR encodings.
- **Lean FRO engineering: Lean core improvements and mathlib maintenance** — leanprover/lean4 and mathlib4 repositories; Lean FRO blog (lean-lang.org/fro). Her FRO work is the current state of the art in making Lean core usable — she is literally building the infrastructure Effect Lean sits on.
- **A formal proof of the Kepler conjecture era mathlib maintenance and mathlib3→4 porting** — leanprover-community. The mathlib3→4 port she helped coordinate is a live case study in migrating a large Lean codebase across versions — analogous to keeping generated Lean code stable across Lean releases.

**Repos & tools**
- [leanprover/lean4](https://github.com/leanprover/lean4) — Lean FRO (Baanen's employer) maintains this repo.
- [leanprover-community/mathlib4](https://github.com/leanprover-community/mathlib4) — Baanen is a mathlib maintainer; conventions here govern Effect Lean's generated code style.
- [lean-fro (GitHub org)](https://github.com/lean-fro) — Lean FRO's own repos (e.g., bindings, tooling experiments).

## Study first
1. Counting to Ten and Doubling It (ITP 2022)
2. Lean FRO blog posts on Lean development priorities
