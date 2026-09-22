# 007 — Gordon Plotkin

**Cluster:** C1 — Foundations of computation & effects
**Roster role:** operational semantics (PCF, CBPV)
**PRD anchors:** §29 correspondence, §31 concurrency

## Why this engineer
Plotkin's structural operational semantics and adequacy theorems define what PRD §29 Level 2 ('formal operational/denotational semantics for the Effect IR') must deliver: an inductively defined relation plus a proof that Lean-level evaluation matches it. CBPV gives the compute/return-value split the IR's Bind/Pure distinction mirrors.

## References for Effect Lean
**Key works**
- **LCF considered as a programming language** — Theoretical Computer Science, vol. 5, 1977. PCF — the minimal language with functions + recursion + fixpoints; the right core calculus for proving your IR translation semantics-preserving
- **Call-by-name, call-by-value and the lambda-calculus** — Theoretical Computer Science, vol. 1, 1975. Definitive account of the evaluation-order distinction that any TS→IR lowering must get right (TS is call-by-value; Lean terms are call-by-name/cbv-pure)
- **Call-by-push-value** — PhD thesis / research monograph, University of Edinburgh (also LICS '99 invited paper 'Adequacy for algebraic effects'), 2001. CBPV decomposes effects into values/computations with an algebraic treatment — the most modern foundation for an effect-handling IR
- **Adequacy for algebraic effects** — Proceedings of FOSSACS 2001, LNCS 2030 (with John Power), 2001. Algebraic effects: operations + handlers semantics — underlies Eff, Koka, and Effect-TS's own model
