---
id: T-P6-777
title: "a late fault is not lost without a word when a DRT worker is stopped"
phase: P6
lane: drt
status: in-progress
owner: obj-O1-rev-430
claimed_at: 2026-12-31T09:15Z
size: S
priority: critical-path
depends_on: [T-P6-616]
human_gate: null
touches:
  - "docs/cli.md"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/stopped-worker.test.ts"
  - "spec/components/009-drt-encoding.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-777 — A late fault is not lost without a word when a DRT worker is stopped

> **Filed 2026-12-31T09:15Z under PROTOCOL §16** (O3) by obj-O1-rev-430, on the coordinator's order. Reviewer: obj-O1-rev-262.

## Goal
A function that throws after it has returned never counts as agreeing because the worker that would have shown the throw was stopped.

## Why
Two orders of events lose such a throw on c94913187, both reproduced without load:
1. The worker counts what is open and then asks Node whether anything holds the event loop. A callback that runs in between can start an `unref()`ed timer, which nobody counts any more.
2. The worker sends a fault and then notes "nothing open". The runner, late in reading, stops the worker at the answer before that fault, and never reads it.

The row "derives stays open for the calls after it" was red once under load: its work had ended before the next call. The report it got was right.

## Instructions
Count at the moment Node says that the loop is empty. Compare the faults sent with the faults read when a worker is stopped. No longer waits. Each row has a certain order, by signals and not by load.

## Acceptance criteria
- [ ] Rows for both orders, red without the repair and green with it, in the runner and in the report of a whole run
- [ ] The rows of what stays open depend on no clock
- [ ] Said here: whether a function that the front end accepts can do this, alone, by its module's load code or by an external member, and what the corpus holds
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
