# 025 — Makarius Wenzel

**Cluster:** C3 — Proof-assistant builders
**Roster role:** Isabelle/PIDE (IDE-kernel integration)
**PRD anchors:** §39 diagnostics, §37 tactics

## Why this engineer
Wenzel's PIDE solved continuous, incremental checking of proofs inside an editor — the architecture question behind effect-lean's VS Code proof status and goal inspection. PIDE's document model is the prior art for incremental proof-obligation display.

## References for Effect Lean
**Key works**
- **Isabelle/Isar — a Generic Framework for Structured Human-Readable Proofs (with the Isar reference manual)** — Isabelle distribution / TPHOLs-era publications, 2007. Structured proof language design — a model for the human-readable proof layer your generator emits above raw kernel terms.
- **Asynchronous User Interaction and PIDE (Makarius Wenzel, 'Isabelle/PIDE' system papers)** — ITP/UITP workshops and Isabelle documentation, 2014. Architecture for a tool ecosystem around a prover kernel (sessions, hover, diagnostics) — how Effect Lean's editor/CI integration should be shaped.
- **The Isabelle System Manual and PIDE documentation** — isabelle.in.tum.de, 2010. Concrete reference for managing prover sessions, incremental checking, and build artifacts — directly analogous to emitting and checking Lean files in bulk.
