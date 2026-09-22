# 009 — Philip Wadler

**Cluster:** C1 — Foundations of computation & effects
**Roster role:** monads as sequencing & free theorems
**PRD anchors:** §22 core IR, §23 example IR

## Why this engineer
Wadler's 'Monads for functional programming' shows why Effect.gen desugars into Bind/Map/Pure and nothing else; his free-theorems work hints at properties inferable from polymorphic types — a source of candidate invariants (§8 secondary goals). The PRD's example IR in §23 is Wadler-shaped.

## References for Effect Lean
**Key works**
- **Theorems for free!** — Proceedings of the 4th ACM Conference on Functional Programming Languages and Computer Architecture (FPCA '89), 1989. Free theorems from parametricity: many invariants of generic code come automatically — use to discharge properties of the IR's polymorphic combinators without extra proofs
- **Comprehending monads** — Mathematical Structures in Computer Science, vol. 2 no. 4 (also conference version at ACM LFP/PEPM 1990-92), 1992. Monads and comprehension syntax as programming interface — the practical bridge between Effect's do-notation/pipe style and a monadic Lean encoding
- **Monads for functional programming** — Advanced Functional Programming, First International Spring School on Advanced Functional Programming Techniques, LNCS 925 (Springer), 1995. The tutorial that taught a generation how to program with monads (state, exceptions, I/O interpreters) — directly applicable to structuring the Lean 4 effect model and its interpretation
- **How to declare an imperative** — ACM Computing Surveys, vol. 29 (also POPL '95 'How to declare an imperative' with Phil Trinder? — see ACM TOPLAS 1997 for journal), 1997. Marries monads with linear/unique typing to tame imperative effects — precedent for encoding Effect's scoped resources linearly in Lean
