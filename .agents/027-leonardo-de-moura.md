# 027 — Leonardo de Moura

**Cluster:** C4 — Lean 4 core, present day
**Roster role:** Lean 4 creator; Z3 co-creator
**PRD anchors:** §37 tactics, §36 LB-001

## Why this engineer
De Moura built the elaborator, kernel, and tactic framework the entire backend emits into — and previously co-built Z3, the SMT heritage behind omega/grind-style arithmetic discharge. His DSL/elaboration machinery (elab, macros, do-notation) is where effect_simp/effect_reduce plug in.

## References for Effect Lean
**Key works**
- [The Lean 4 Theorem Prover and Programming Language](https://link.springer.com/chapter/10.1007/978-3-030-79876-5_15) — CADE 2021 (Automated Deduction – CADE 28, LNCS), 2021. The canonical Lean 4 paper: design goals of self-hosting, macro system, and runtime — directly informs how generated Effect Lean code compiles and runs.
- [Z3: An Efficient SMT Solver](https://link.springer.com/chapter/10.1007/978-3-540-78800-3_24) — TACAS 2008 (LNCS 4963), 2008. Foundational SMT paper; Z3 is the standard backend Lean tactics bridge to (via foreign contact/leantar), relevant for effect_simp's arithmetic discharge.
- **Counting non-confluent overloading in Lean's elaborator — talk series 'The Lean 4 compiler architecture' / Lean community talks** — Lean community / Lean FRO talks. De Moura's talks on elaborator and compiler internals (do-notation, coercions, overloads) are the best preparation for writing DSL elaboration layers like effect_reduce.

**Repos & tools**
- [leanprover/lean4](https://github.com/leanprover/lean4) — The Lean 4 core: elaborator, compiler, tactics. The codebase Effect Lean's tactic layer will extend.
- [Z3Prover/z3](https://github.com/Z3Prover/z3) — SMT backend used with Lean tactics; relevant if effect_simp delegates linear arithmetic to Z3.

## Study first
1. The Lean 4 Theorem Prover and Programming Language (CADE 2021)
2. Lean 4 elaborator source: src/Lean/Elab in leanprover/lean4
3. Lean metaprogramming book (leanprover-community)
