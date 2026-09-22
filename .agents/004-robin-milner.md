# 004 — Robin Milner

**Cluster:** C1 — Foundations of computation & effects
**Roster role:** LCF discipline & ML
**PRD anchors:** §37 tactics, §57 TCB, §18.1 type inference

## Why this engineer
Milner's LCF made theorems an abstract type constructible only by sound primitives — the rule Effect Lean's tactic layer must obey so generated tactics can never fabricate a 'proven' status. His Hindley–Milner inference is also the shape of the type recovery the extractor performs on TS code before translation.

## References for Effect Lean
**Key works**
- **A theory of type polymorphism in programming** — Journal of Computer and System Sciences, vol. 17, 1978. Hindley–Milner inference plus the design of ML — the source-language type discipline TypeScript code will be inferred into before translation
- **Logic for computable functions: motivation and LCF** — Symposium Programmeri? — Proc. Symp. on Programming, LNCS 19 (Springer); LCF system report, 1972. The tactic/theorem-prover architecture (theorems as an abstract type, only sound primitives construct them) that Lean's kernel+elaborator model and any 'verified metaprogram' layer must follow
- **Processes: a mathematical model of computing agents** — Logic Colloquium '73 (North-Holland), 1975. Early process algebra thinking, useful background for modeling concurrent effectful resources
