# 029 — Gabriel Ebner

**Cluster:** C4 — Lean 4 core, present day
**Roster role:** simp engine performance
**PRD anchors:** §37 tactics

## Why this engineer
Ebner maintained the congruence-closure/rewriting core every generated tactic script bottoms out in. Knowing what simp can and cannot close cheaply decides how the compiler shapes proof obligations so most discharge automatically.

## References for Effect Lean
**Key works**
- [Elaboration with Reachability and its Application to Deduction](https://link.springer.com/chapter/10.1007/978-3-319-66107-2_19) — ITP 2017 (LNCS 10499), 2017. Ebner, Ullrich, Roesch, Avigad: the elaboration architecture (overloads, unification hints) behind Lean's term elaboration — the foundation any DSL tactic must coexist with.
- **Lean 3/4 simp engine and mathlib automation contributions** — leanprover/lean + leanprover/lean4 repositories. The congruence-closure-based simp set implementation is the direct model for effect_simp: rewrite rule registration, simp lemmas, discharge via recursion into other tactics.
- **one GitHub issue/discussion corpus on simp internals and omega/linear arithmetic in Lean** — leanprover/lean4 issues. Ebner's issue commentary documents simp design decisions rarely written elsewhere.

**Repos & tools**
- [leanprover/lean4](https://github.com/leanprover/lean4) — Lean 4 simp lives at src/Lean/Meta/Tactic/Simp — the pattern for effect_simp.
- [leanprover-community/mathlib4](https://github.com/leanprover-community/mathlib4) — Shows simp lemmas written at scale, simp attribute conventions, and simp_arith-style extensions.

## Study first
1. Lean.Meta.Tactic.Simp sources in leanprover/lean4
2. Elaboration with Reachability (ITP 2017)
3. The Lean 4 metaprogramming book chapter on simp
