---
id: T-P6-420
title: "A run under the tracer takes about twice as long (28.8 s against 14.9 s for one verify): measure where the time goes, before any repair"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-27T21:06Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/test-record-trace.c"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-420 — Where the tracer spends its time

> **Filed 2026-12-27T19:50Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
Numbers that say which stops of the tracer cost what, and whether a repair is worth ending every record once.

## Why
One `ts-lean verify` took 28.8 s traced and 14.9 s plain, one run each. Every file that runs alone pays that.

## Read first
- `scripts/lib/test-record-trace.c`, `runAlone` in `scripts/lib/test-record.mjs`.

## Instructions
1. Several runs each, at a low load; the number of stops per call; the time for the log and for reading it.
2. Change nothing: a change of the tracer ends every record.

## Acceptance criteria
- [ ] The numbers and a proposal, in the handoff log

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
