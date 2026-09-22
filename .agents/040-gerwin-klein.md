# 040 — Gerwin Klein

**Cluster:** C5 — Verified compilers & source↔model correspondence
**Roster role:** seL4 refinement (spec↔model↔impl)
**PRD anchors:** §29 correspondence strategy

## Why this engineer
Klein led seL4: machine-checked proof that an implementation refines an executable specification refines an abstract one. That three-level refinement discipline is exactly PRD §29's Level 1→2→3 ladder, already solved for a systems kernel.

## References for Effect Lean
**Key works**
- [seL4: Formal Verification of an OS Kernel](https://sel4.systems) — SOSP, 2009. Landmark end-to-end refinement proof of a real system; the model of scaling correspondence proofs across abstraction levels (abstract spec → refined spec → implementation).
- **Comprehensive formal verification of an OS microkernel (with Heiser et al.)** — ACM Transactions on Computer Systems 11(1), 2014. Full verified-stack claim including access-control integrity — a template for proving multiple invariants (authorization, state machine) over one model.
- [seL4 proof repositories (l4v)](https://github.com/seL4/l4v) — GitHub, seL4/l4v, 2014. Maintained artifact of industrial-scale proof engineering: refinement frameworks and monadic hoare logic — reusable proof patterns for Lean-based verification.

## Study first
1. Refinement between abstract and executable specs
2. Proof engineering at scale: repository/session structure and automation
3. Security (integrity, authority confinement) as derived invariants
