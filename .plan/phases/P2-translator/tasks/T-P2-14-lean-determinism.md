---
id: T-P2-14
title: "Lean output determinism gate"
phase: P2
lane: translate
status: claimed
owner: omp-translate-08
claimed_at: 2026-09-29T10:10:00Z
size: S
priority: normal
depends_on: [T-P2-09]
human_gate: null
touches:
  - "scripts/check-determinism.mjs"
  - "scripts/check-steps/78-lean-determinism.mjs"
kpis: [TSL-S6]
adrs: []
evidence: []
ccr: CCR-EL-144
---

# T-P2-14 — Lean output determinism gate

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-09](T-P2-09-corpus-lean.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md)

## Goal

`check-determinism --lean` translates the corpus twice in separate processes and fails on any byte difference in the generated Lean or source maps.

## Why

TSL-S6 covers every generated artefact, not just TSIR (review missing-task T-P2-14).

## Read first

- `scripts/check-determinism.mjs`

## Deliverables

- the mode + step

## Instructions

1. —

## Acceptance criteria

- [ ] the step passes; a scratch nondeterminism makes it fail
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
