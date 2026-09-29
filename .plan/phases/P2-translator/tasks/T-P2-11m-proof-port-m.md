---
id: T-P2-11m
title: "Proof port: FieldPathProject, PermissionProvenance (if landed by H-2)"
phase: P2
lane: translate
status: claimed
owner: omp-proof-D
claimed_at: 2026-09-29T16:01Z
size: M
priority: normal
depends_on: [T-P2-13, T-P1-10]
human_gate: null
touches:
  - "proof/TsLeanProofs/FieldPathProject.lean"
  - "proof/TsLeanProofs/PermissionProvenance.lean"
  - "proof/TsLeanProofs.lean"
  - ".plan/reports/P2-proof-port/T-P2-11m.md"
kpis: []
adrs: []
evidence: []
---

# T-P2-11m — Proof port: FieldPathProject, PermissionProvenance (if landed by H-2)

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-13](T-P2-13-proofs-scaffold.md), [T-P1-10](../../P1-lean-core/tasks/T-P1-10-fixpoint-reasoning.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md)

## Goal

If H-2 landed the in-flight fixtures `field-path-project.ts` / `permission-provenance.ts` (≈ 15 theorems), port them like T-P2-11a…l. If they were parked, mark this task `dropped` with the reason.

## Why

Review I18: the in-flight work was assigned to no one.

## Read first

- `.plan/reports/M0-baseline.md` (what H-2 decided)

## Deliverables

- the ports or a drop note

## Instructions

1. Add their stubs/imports to `proof/TsLeanProofs.lean` (append-only).

## Acceptance criteria

- [ ] as T-P2-11a…l
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
