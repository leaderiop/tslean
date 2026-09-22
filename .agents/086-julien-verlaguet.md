# 086 — Julien Verlaguet

**Cluster:** C11 — Testing, differential validation & review
**Roster role:** Infer engineering lead
**PRD anchors:** §34 obligations, §47 golden tests

## Why this engineer
Verlaguet built Infer into an industrial-scale static analyzer — proof that IR-based verification tooling can run continuously over large real codebases. Infer's triage culture (which reports matter) informs the PRD's risk-based invariant selection and obligation prioritization.

## References for Effect Lean
**Key works**
- [Infer: open-source static analyzer (separation-logic based)](https://github.com/fbinfer/infer) — GitHub repository (fbinfer/infer), 2015. The best large-scale example of an industrial IR-based analyzer written in OCaml — an architectural and engineering-practice reference for Effect Lean's IR toolchain.
- [Compositional Shape Analysis by Means of Bi-Abduction (with Calcagno, Distefano, O'Hearn, Yang)](https://dl.acm.org/doi/10.1145/1480881.1480917) — POPL, 2009. The algorithmic core of Infer: compositional per-procedure analysis — a model for making Effect Lean's per-module translation and checking scalable.

## Study first
1. Infer repo + architecture docs
2. Bi-Abduction (POPL 2009)
