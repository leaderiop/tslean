# 054 — C. A. R. Hoare

**Cluster:** C7 — Program logic & specification engineering
**Roster role:** axiomatic semantics; CSP; monitors
**PRD anchors:** §32 specs, §33.6 authorization, §31 concurrency

## Why this engineer
Hoare triples are the conceptual core of requires/ensures; monitors give the invariant-per-operation pattern for service methods; CSP is the fallback model if fibers are ever formalized. The 1969 paper remains the shortest complete statement of what the spec layer compiles into.

## References for Effect Lean
**Key works**
- **An Axiomatic Basis for Computer Programming** — Communications of the ACM 12(10), 1969. The founding paper: {P} S {Q} triples and the axioms every requires/ensures layer ultimately descends from.
- **Communicating Sequential Processes** — Communications of the ACM 21(8), 1978. Compositional reasoning about concurrent interacting processes; informs modeling Effect concurrency in the IR.
- **Monitors: An Operating System Structuring Concept** — Communications of the ACM 17(10), 1974. Invariants maintained across procedure boundaries on shared state — the pattern for object-level invariants checked at method exit.
- **The Verifying Compiler: A Grand Challenge for Computing Research** — Journal of the ACM 50(1), 2003. Articulates the machine-checked end-to-end verification goal Effect Lean is a concrete instance of.

## Study first
1. The 1969 CACM paper (know the assignment/failure axioms cold)
2. Monitors (1974) for invariant-per-operation reasoning
3. CSP book (Prentice Hall, 1985) if modeling Effect fibers/concurrency
