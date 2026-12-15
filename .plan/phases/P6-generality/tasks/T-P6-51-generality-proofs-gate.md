---
id: T-P6-51
title: "The generality proof libraries are gated: a check-step re-runs `verify --project --proofs` for each D-13 library with a proof library"
phase: P6
lane: evidence
status: in-progress
owner: wf80-impl-T-P6-51
claimed_at: 2026-12-15T02:05:11Z
size: S
priority: normal
depends_on: [T-P6-03a]
human_gate: null
touches:
  - "scripts/check-steps/89-generality-proofs.mjs"
  - "tests/generality-proofs-step.test.ts"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: [TSL-E1]
adrs: []
evidence: []
ccr: CCR-EL-310
---

# T-P6-51 — The generality proof libraries are gated

> **Status:** `todo` · **Size:** S · **Lane:** evidence · **Priority:** normal
> **Depends on:** [T-P6-03a](T-P6-03a-generality-proofs-a.md)
> **Filed by:** T-P6-03a (wf79-impl-T-P6-03a, 2026-12-15).

## Goal

`pnpm check` fails when a generality proof library stops checking: a check-step runs, for every `proof/TsLeanProofs/Generality/<X>/` that holds a library, `pnpm -s ts-lean verify --project <its D-13 tsconfig> --proofs <Lib> --proof-dir proof/TsLeanProofs/Generality/<X> --gate` and requires verdict `pass` with the theorems step `pass` and every theorem PROVEN.

## Why

T-P6-03a's proofs (`proof/TsLeanProofs/Generality/A/SemverProofs.lean`, about `TsLeanProject.Semver.Shared.compareNumber`/`compareIdentifier`) import the generated project namespace, so they are not part of the `TsLeanProofs` library check-step 76 builds; nothing in `pnpm check` rebuilds them. A translator change that alters the emitted `compareIdentifier` (T-P6-03a's mutants M1/M3 show the characterization `compareIdentifier_eq` breaks on any such change) would go unnoticed until T-P6-EXIT re-measures.

## Instructions

1. Add the check-step (append-only class, PROTOCOL §8); map each `Generality/<X>` to its fixture tsconfig in one table in the step.
2. Keep it under the step's time budget: one verify per library, its workspace under `.tmp/`.

## Acceptance criteria

- [ ] the step passes on `main` with T-P6-03a's library, and fails (exit ≠ 0, naming the theorem) on a probe copy where one proof is broken — `tests/generality-proofs-step.test.ts`
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- New properties (T-P6-03a/b/c).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
