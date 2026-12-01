---
id: T-P2-16
title: "Mutation-testing gate for tsir, front and translate"
phase: P2
lane: translate
status: in-progress
owner: wf19-impl-T-P2-16
claimed_at: 2026-12-01T05:01:09Z
size: M
priority: normal
depends_on: [T-P2-06, T-M0-16]
human_gate: null
touches:
  - "package.json"
  - "pnpm-lock.yaml"
  - "stryker.config.*"
  - "scripts/check-steps/65-mutation.mjs"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
  - "tests/mutation-gate.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-260
---

# T-P2-16 — Mutation-testing gate for tsir, front and translate

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-06](T-P2-06-emit-functions.md), [T-M0-16](../../M0-stabilize/tasks/T-M0-16-planned-gates.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md)

## Goal

Stryker runs per package with a mutation score ≥ 80 (the repo's planned DoD gate, triggered by the first src packages), as a step or a documented nightly gate if it's too slow for `pnpm check`.

## Why

The DoD planned gate '13+ stryker per package ≥ 80' is triggered by these packages (review I6; T-M0-16).

## Read first

- `spec/process/definitions-of-done.md` › Planned gates

## Deliverables

- the config + step/nightly + DoD row + CCR

## Instructions

1. Measure the runtime first. Over 5 min → nightly (T-P4-08) plus a PR-scoped incremental run.

## Acceptance criteria

- [ ] scores ≥ 80 for the three packages (report)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
