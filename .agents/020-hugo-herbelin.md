# 020 — Hugo Herbelin

**Cluster:** C3 — Proof-assistant builders
**Roster role:** interactive proof engineering
**PRD anchors:** §37 tactics, §38 source mapping

## Why this engineer
Herbelin maintained Coq's interactive proof experience for decades: how proof state, goal display, and scripting interact when humans finish what automation starts. Effect Lean's proof-navigation UX (obligation → goal → source location) is this problem in a new skin.

## References for Effect Lean
**Key works**
- **A Metatheory of Formation Rules for Inductive Types (work within the Coq CIC meta-theory effort, e.g. 'A Meta-Theory of Inductive Constructions' line)** — Coq development / CSL-era publications, 2005. Grounds the correctness of the inductive-type elaboration your TS→Lean generator will emit.
- **Normalization by Evaluation for Dependent Types / classical type theory papers (e.g. 'Call-by-Name Computability and Classical Logic' lineage)** — Various logic/CS venues, 2005. Clarifies how proofs-as-programs interacts with effects — informs how Effect computations map into proof terms.
- **Coq'Art contributor / Coq reference manual curation** — coq.inria.fr documentation, 2004. Practical reference for tactic-style proof construction, the model for generating maintainable proof scripts rather than brittle term proofs.
