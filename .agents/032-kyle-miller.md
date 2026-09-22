# 032 — Kyle Miller

**Cluster:** C4 — Lean 4 core, present day
**Roster role:** Lean core/mathlib infrastructure
**PRD anchors:** §36 LB-003, §52 reproducibility

## Why this engineer
Miller maintains the build and name-resolution infrastructure that keeps a large Lean ecosystem coherent — stable declaration naming (LB-003) and toolchain pinning live here. Generated modules must survive toolchain churn; his maintenance practice shows how.

## References for Effect Lean
**Key works**
- **Contributions to mathlib4 core tactics: ring engine refactoring, linarith/polyrith adjacent work, Mathlib.Tactic.Linarith** — leanprover-community/mathlib4 pull requests. Miller's refactors show how production tactic code is structured, tested, and documented in the Lean ecosystem — house style for effect_simp/effect_reduce.
- **Lean 4 LaTeX rendering and Infoview/pretty-printer improvements** — leanprover/lean4 pull requests. Pretty-printing of custom DSL syntax (Effect IR inside Lean goals) is a Miller-specialty area.
- **Huawei ISC/Lean group formalization and tactic work (2021–2023 era)** — Huawei ISCAS Lean team publications / mathlib contributions. Shows industrial-scale Lean tactic development comparable to what Effect Lean needs.

**Repos & tools**
- [leanprover-community/mathlib4](https://github.com/leanprover-community/mathlib4) — Where Miller's tactic infrastructure (ring, linarith internals, pretty printing) is studied.
- [leanprover/lean4](https://github.com/leanprover/lean4) — Miller's core contributions (pp, elab improvements) land here.

## Study first
1. mathlib4 Mathlib/Tactic/Ring
2. mathlib4 Mathlib/Tactic/Linarith
3. Kyle Miller's GitHub activity (fkyl)
