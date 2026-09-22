# 049 — Chris Hawblitzel

**Cluster:** C6 — Rust-verification precedents (Aeneas lineage)
**Roster role:** Verus; IronFleet invariant-driven proofs
**PRD anchors:** §11.1 idempotency, §33.5 conservation

## Why this engineer
Hawblitzel proved distributed-system invariants (IronFleet) and now co-leads Verus. His methodology — pick the state invariant, derive obligations, discharge mechanically — is precisely the payment-idempotency proof pattern of the PRD's flagship use case.

## References for Effect Lean
**Key works**
- [IronFleet: Proving Practical Distributed Systems Correct](https://dl.acm.org/doi/10.1145/2815400.2815416) — SOSP 2015, 2015. Canonical methodology for verified state-machine refinement — the blueprint for proving money-conservation/idempotency invariants.
- **Verus: Verifying Rust Programs using Linear Ghost Types** — ICFP 2023, 2023. Co-authored; see Lattuada entry.

**Repos & tools**
- [verus-lang/verus](https://github.com/verus-lang/verus) — Hawblitzel is a core Verus developer; the repo includes verified systems examples modeled on IronFleet methodology.
