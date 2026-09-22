# 022 — Michael J. C. Gordon

**Cluster:** C3 — Proof-assistant builders
**Roster role:** HOL lineage & industrial verification
**PRD anchors:** §57 TCB, §29 correspondence

## Why this engineer
Gordon built HOL: classical logic as a small-kernel theory, proven at industrial scale for hardware. The HOL methodology — derive everything from a tiny core, never trust automation — is the trust posture PRD §57 demands of the Lean backend.

## References for Effect Lean
**Key works**
- **HOL: A Proof Generating System for Higher-Order Logic** — Cambridge technical report / HOL system, 1988. The original LCF-style kernel design: all proofs must pass through a small soundness-critical core — the architecture Lean and your pipeline inherit.
- **Mechanizing Programming Logics in Higher-Order Logic (with the HOL verification work)** — Cambridge / current trends in hardware verification and automated theorem proving, 1989. Early embedding of program logics (Hoare-style) in a general prover — template for expressing Effect-style invariants in Lean.
- **Introduction to the HOL System (HOL documentation, Cambridge)** — hol-theorem-prover.com / Cambridge CL, 1993. Explains how logical kernels stay small while tactic layers grow — a direct lesson for TCB discipline in Effect Lean.
