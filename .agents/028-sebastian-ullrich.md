# 028 — Sebastian Ullrich

**Cluster:** C4 — Lean 4 core, present day
**Roster role:** Lean 4 compiler, module system, LSP
**PRD anchors:** §36 LB-002/007, §52 reproducibility

## Why this engineer
Ullrich implemented the deterministic compiler pipeline and language server the generated project depends on; pinned toolchains and stable builds (LB-007) are his home turf. His reference-counting runtime paper explains the performance envelope of generated code.

## References for Effect Lean
**Key works**
- [The Lean 4 Theorem Prover and Programming Language](https://link.springer.com/chapter/10.1007/978-3-030-79876-5_15) — CADE 2021, 2021. Joint paper with de Moura covering the self-hosted Lean 4 design Ullrich largely implemented.
- [Counting Immutable Beans: Reference Counting Optimized for Purely Functional Data Structures](https://dl.acm.org/doi/10.1145/3341702) — ICFP 2019, 2019. Ullrich & de Moura's RC paper for Lean's runtime; explains the memory/perf model of code your IR→Lean generator emits.
- **Lean 4 compiler and LSP work — talks and documentation (Lean 4 'The type class resolution system', compiler internals)** — Lean community talks / leanprover docs. Type class resolution and the LSP underpin tooling an Effect Lean IDE experience would build on.

**Repos & tools**
- [leanprover/lean4](https://github.com/leanprover/lean4) — Ullrich was the primary implementer of Lean 4's compiler, module system, and LSP in this repo.

## Study first
1. Counting Immutable Beans (ICFP 2019)
2. Lean 4 compiler source: src/Lean/Compiler
3. Lean 4 language server source: src/Lean/Server
