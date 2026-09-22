# 026 — John Harrison

**Cluster:** C3 — Proof-assistant builders
**Roster role:** HOL Light; verified floating point at Intel
**PRD anchors:** §59 formal coverage, §55 boundaries

## Why this engineer
Harrison proved the critical corner (floating-point algorithms) of a shipping product while leaving the rest to conventional QA — the exact 'risk-based verification' posture of PRD §59. His *Handbook of Practical Logic and Automated Reasoning* is also the implementer's reference for the decision procedures behind generated tactics.

## References for Effect Lean
**Key works**
- **HOL Light: A Tutorial Introduction / HOL Light repository** — github.com/jrh13/hol-light, 1996. The extreme small-TCB reference implementation: a kernel small enough to audit personally — the mindset for Effect Lean's trusted base.
- **Handbook of Practical Logic and Automated Reasoning** — Cambridge University Press (free code at cl.cam.ac.uk/~jrh13/atp), 2009. The best practical guide to implementing decision procedures, SAT, unification, and proof-producing automation — core machinery for a translator/proof-synthesizer.
- **A Machine-Checked Theory of Floating Point Arithmetic (with work on Intel IA-64 division verified in HOL Light)** — TPHOLs / ITP lineage, 1999. Demonstrates proving money-critical-grade arithmetic properties (floats) — the same rigor class as money conservation invariants in Effect Lean.
