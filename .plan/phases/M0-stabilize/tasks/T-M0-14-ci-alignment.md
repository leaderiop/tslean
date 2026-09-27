---
id: T-M0-14
title: "Align CI with the plan (Node pin, then Go removal)"
phase: M0
lane: process
status: claimed
owner: omp-proc-m0-14
claimed_at: 2026-09-27T00:35:10Z
size: S
priority: normal
depends_on: [T-M0-02]
human_gate: null
touches:
  - ".github/workflows/check.yml"
kpis: []
adrs: []
evidence: []
---

# T-M0-14 — Align CI with the plan (Node pin, then Go removal)

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> **Depends on:** [T-M0-02](T-M0-02-pin-toolchains.md)
> **Unblocks:** [T-M0-EXIT](T-M0-EXIT-m0-exit.md), [T-P0-15](../../P0-front-end/tasks/T-P0-15-legacy-bridge-ts7.md), [T-P4-08](../../P4-drt/tasks/T-P4-08-nightly-ci.md)

## Goal

`.github/workflows/check.yml` uses `node-version-file: .node-version` (not a hard-coded Node 24), runs `pnpm check` exactly as the DoD says, and carries a comment that the Go/TypeScript-clone steps are removed by T-P0-15.

## Why

Review I5: CI runs Node 24 while H-8 pins 22.22.0, and it installs Go and clones microsoft/TypeScript. None of that was in the plan, so CI and the local gates would drift apart.

## Read first

- `.github/workflows/check.yml`
- `.node-version` (T-M0-02)

## Deliverables

- the workflow change

## Instructions

1. Don't enable schedules here (T-P4-08, human gate H-10).

## Acceptance criteria

- [ ] `node -e "require('js-yaml').load(require('fs').readFileSync('.github/workflows/check.yml','utf8'))"` parses
- [ ] the workflow references `.node-version`
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Agents can't observe CI runs without a push (H-10). Validate the syntax locally.

## Out of scope

- Nightly jobs (T-P4-08)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
