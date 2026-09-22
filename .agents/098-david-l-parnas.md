# 098 — David L. Parnas

**Cluster:** C13 — Delivery, DX & process
**Roster role:** information hiding; documented assumptions
**PRD anchors:** §35 proof organization, §32 specs, §57 TCB

## Why this engineer
Parnas gave the two disciplines Effect Lean's architecture rests on: decompose so each module hides one design decision (TS frontend / Effect IR / Lean backend), and document every assumption so proofs survive implementation change. 'A Rational Design Process' is the honest framing for how generated+hand-written proof artifacts must be maintained.

## References for Effect Lean
**Key works**
- [On the Criteria To Be Used in Decomposing Systems into Modules](https://dl.acm.org/doi/10.1145/361598.361623). Defines information hiding vs. flowchart decomposition — the criterion for deciding Effect Lean's module boundaries (surface TS frontend / Effect IR / Lean backend should each hide one design decision).
- **Designing Software for Ease of Extension and Contraction**. Module design as a family of virtual machines; guides which Effect Lean features (new IR passes, new invariant checkers) must be independently extractable modules.
- [A Rational Design Process: How and Why to Fake It](https://doi.org/10.1109/TSE.1986.6312940). Argues the ideal process is unattainable but documentation must be retro-fitted to look rational — directly applicable to Effect Lean's proof-file layout and the discipline of documenting every translation assumption.
- **Document-Based Design for Today's Systems (with D. M. Weiss)**. Documents-as-quasi-formal-spec (the 'quasi-formal' Parnas style of tabular documentation) is a template for Effect Lean's machine-checkable assumption records between TS source and Lean proofs.

## Study first
1. On the Criteria To Be Used in Decomposing Systems into Modules (1972)
2. A Rational Design Process: How and Why to Fake It (1986)
