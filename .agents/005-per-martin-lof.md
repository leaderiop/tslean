# 005 — Per Martin-Löf

**Cluster:** C1 — Foundations of computation & effects
**Roster role:** dependent type theory
**PRD anchors:** §24 types, §25 model, §57 TCB

## Why this engineer
Martin-Löf's type theory is the source of the Prop/Type universe structure the Lean backend emits into, and of the judgmental-equality rules that decide whether generated obligations type-check. Understanding universes and inductive families keeps the IR type translation (§24) honest.

## References for Effect Lean
**Key works**
- **An intuitionistic theory of types** — Bibliopolis (predicative version 1972; published in 'Twenty-five years of constructive type theory', OUP 1998), 1971. The type theory Lean's kernel implements (modulo impredicative Prop); defines Pi, Sigma, identity, universes — the target type system
- **Constructive mathematics and computer programming** — Logic Colloquium '82 (North-Holland), 1984. The clearest statement of programs-as-proofs in dependent type theory — how to treat a program and its specification in one language
- **On the meanings of the logical constants and the justifications of the logical laws** — Nordic Journal of Philosophical Logic, vol. 1 (lectures 1983-84), 1996. Judgments-as-types and meaning explanations — the conceptual basis for specifying the Effect IR's semantics before proving theorems about it
