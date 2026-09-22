# 063 — Stephen Brookes

**Cluster:** C8 — Concurrency semantics (V1+)
**Roster role:** concurrent separation logic (model)
**PRD anchors:** §31 concurrency

## Why this engineer
Brookes proved CSL sound via action-trace semantics — the standard route for later giving fibers an interleaving semantics with resource ownership, as a conservative extension of the sequential IR rather than a redesign. Defines the ceiling of what the MVP model may claim.

## References for Effect Lean
**Key works**
- **A Semantics for Concurrent Separation Logic** — ACM TOPLAS 29(3), 2007 (also PPDP 2004 version), 2007. The canonical soundness proof of CSL via action-trace semantics — the template for giving an interleaving semantics under a resource-ownership discipline, i.e. how fibers would be modeled after the sequential core.
- **Communicating Sequential Processes (semantics of parallel programs; with A.W. Roscoe)** — Distributed Computing / Oxford PRG monograph line, 1980s, 1985. Trace/refusal semantics of parallel composition — background for whether Effect's structured concurrency (fiber trees, cancellation) needs event-order semantics rather than a pure denotation.
- **The Essence of Parallel Algol** — LICS 1996 (Brookes), 1996. Denotational semantics for a parallel higher-order imperative language with effects — closest classical analogue to giving parallel semantics for an effect-typed core like Effect's IR.
- **Concurrent Separation Logic (foundational companion: O'Hearn, 'Separation Logic and Concurrency')** — ACM TOPLAS 29(3), 2007, 2007. O'Hearn's companion paper defines the logic; Brookes supplies the model — together they tell you exactly which ownership rules a fiber-aware Effect semantics must satisfy.

## Study first
1. A Semantics for Concurrent Separation Logic (TOPLAS 2007) + O'Hearn's companion CSL paper
2. The Essence of Parallel Algol (LICS 1996)
3. Trace semantics chapters of his CMU course notes on parallel programming languages
