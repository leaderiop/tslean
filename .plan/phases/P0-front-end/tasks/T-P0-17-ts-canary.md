---
id: T-P0-17
title: "TypeScript 7.x canary"
phase: P0
lane: front
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-28T03:35:00Z
size: S
priority: normal
depends_on: [T-P0-14]
human_gate: null
touches:
  - "scripts/ts-canary.sh"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: [TSL-S6]
adrs: [ADR-EL-003]
evidence: []
ccr: CCR-EL-127
---

# T-P0-17 — TypeScript 7.x canary

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-14](T-P0-14-corpus-parity.md)
> **Unblocks:** [T-P0-EXIT](T-P0-EXIT-p0-exit.md), [T-P4-08](../../P4-drt/tasks/T-P4-08-nightly-ci.md)

## Goal

`sh scripts/ts-canary.sh [version]` installs the given (default: latest 7.x) `typescript` into a temp copy of the repo, runs the TSIR golden check and the front-end tests, and reports shape breaks (type errors in `tsapi.ts`) and behaviour breaks (golden diffs) separately.

## Why

The TS 7 API is `unstable` (R-2). Shape changes show up as compile errors, but checker behaviour changes only show up as TSIR golden diffs. A canary makes upgrades a planned event instead of a surprise.

## Read first

- [RISKS R-2](../../../RISKS.md)
- `scripts/gen-tsir-goldens.mjs --check` (T-P0-14)

## Deliverables

- the script
- a DoD note on the upgrade procedure + a CCR row

## Instructions

1. Never modify the repo's `package.json` or lockfile. Work in `mktemp -d` with a copy (`git worktree add` a detached temp worktree).

## Acceptance criteria

- [ ] `sh scripts/ts-canary.sh 7.0.2` reports `shape: ok, behaviour: ok` (no diffs against the pin itself)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Needs network access for other versions. Report `skipped (offline)` rather than failing.

## Out of scope

- Upgrading the pin

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
