# 008 — John C. Reynolds

**Cluster:** C1 — Foundations of computation & effects
**Roster role:** interference & separation logic origins
**PRD anchors:** §18.1 exclusions, §31 concurrency, §10.6 state

## Why this engineer
Reynolds' syntactic control of interference is the classical theory of what may be assumed about state when two program parts interact — exactly the discipline behind the MVP's 'uncontrolled mutation excluded' stance and the future fiber semantics. His value restriction also explains TS-side restrictions the subset must impose.

## References for Effect Lean
**Key works**
- **Syntactic control of interference** — Proceedings of the 5th ACM Symposium on Principles of Programming Languages (POPL '78), 1978. First discipline ruling out interference between program parts via types — the type-theoretic ancestor of separation/ownership reasoning about resource aliasing
- **Syntactic control of interference, revisited** — Mathematical Foundations of Computer Science 1996 (MFCS), LNCS 1113, 1996. Modernizes SCI using relational parametricity — the linkage you need to connect effect regions with Lean-level aliasing proofs
- **Separation logic: a logic for shared mutable data structures** — Proceedings of LICS 2002 (IEEE), 2002. The paper (with Peter O'Hearn) that introduced separation logic — the standard Lean framework (e.g. Std/Saturn-style separation reasoning) for proving memory-state invariants of translated code
- **Definitional interpreters for higher-order programming languages** — ACM National Conference 1972; reprinted Higher-Order and Symbolic Computation 11, 1998. Source of defunctionalization/CPS — the standard techniques for compiling higher-order TS closures into a first-order IR
