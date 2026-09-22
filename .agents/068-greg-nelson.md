# 068 — Greg Nelson

**Cluster:** C9 — Automated reasoning & semantics-derived tooling
**Roster role:** Nelson–Oppen combination; congruence closure
**PRD anchors:** §37 tactics

## Why this engineer
Nelson's method for combining decidable theories plus his congruence-closure algorithm are the theory under every generated tactic that discharges mixed integer/equality obligations. Shape VCs to stay inside decidable fragments and omega/simp close them automatically.

## References for Effect Lean
**Key works**
- [Simplification by Cooperating Decision Procedures](https://dl.acm.org/doi/10.1145/357073.357079) — ACM TOPLAS 1(2), 1979. The original theory-combination recipe: share equality (congruence closure) and propagate disjunctions — the model for how omega/simp backends in Effect Lean could be composed.
- **A Decision Procedure for Combination of Theories** — Journal of Automated Reasoning 2(1), 1986. The cleaner restatement of the combination method (no case-splitting on shared variables) engineers actually implement; direct blueprint for a Nelson–Oppen module over Lean tactics.
- **Techniques for Program Verification** — PhD thesis, Stanford (SAIL Memo), 1981. Foundational treatment of building verifiers around decision procedures, including symbolic execution + VC generation; close to what Effect Lean's obligation generator must do.
