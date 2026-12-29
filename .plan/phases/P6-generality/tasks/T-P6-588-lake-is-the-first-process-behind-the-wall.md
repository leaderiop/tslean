---
id: T-P6-588
title: 'Lake is the first process behind the wall, so nothing writes any more once its end is told'
phase: P6
lane: process
status: in-progress
owner: obj-O1
claimed_at: 2026-12-29T00:32Z
size: S
priority: critical-path
depends_on: [T-P6-472]
human_gate: null
touches:
  - "packages/cli/src/lean/wall.ts"
  - "packages/cli/test/lean-wall.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-588 — Lake is the first process behind the wall

> **Filed and claimed 2026-12-29T00:32Z under PROTOCOL §16** (O1) by obj-O1, on the coordinator's order, from findings 2 and 3 of the review of T-P6-517 by a23725fad9c9aea9e. An edge of T-P6-316.

## Goal
When a call behind the wall has returned, no process of it is left that could write, and nothing behind it shows the environment of the program that built the wall.

## Why
The first process of the namespace is a helper of `bwrap`. It tells the exit code of `lake` before the namespace is gone: in 3 of 8 runs a process of the package wrote after the call had returned. It also shows its own environment in `/proc/1/environ`, with the folder where it was started. No false result is known from either: the audit reads the files later, in a process of its own. But `wall.ts` and EL-COMP-013 say that all processes end with the call, and the store of T-P6-517 rests on that.

## Instructions
`--as-pid-1`: `lake` is the first process itself, and the kernel tells its end only once all the others are gone. The probe asks for it.

## Acceptance criteria
- [ ] A row, red before: `/proc/1/environ` holds the given environment only
- [ ] The same row, red before: eight processes in sessions of their own write in a loop; after the call has returned nothing changes, ten times
- [ ] A `bwrap` that leaves the option out gives no wall, and the reason says so
- [ ] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
