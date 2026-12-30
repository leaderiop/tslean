---
id: T-P6-656
title: "The queue keeps its last measurement of the processor, and a run of a landing starts at once when it is recent and good"
phase: P6
lane: process
status: dropped
owner: obj-O3
claimed_at: 2026-12-30T13:07Z
size: S
priority: normal
depends_on: [T-P6-447, T-P6-452]
human_gate: null
touches:
  - "scripts/heavy.mjs"
  - "scripts/lib/check-slots.mjs"
  - "tests/heavy-queue.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/check-slots.test.ts"
  - "scripts/check-steps/README.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-656 — A landing does not measure a free machine again

> **Filed 2026-12-29 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order.

## Goal
A run of a landing starts at once when the processor was measured a moment ago and enough of it was idle.

## Why
The queue measures the processor for 20 s before it starts a run, also on a free machine. In the round of place 1 of 2026-12-29, 19:55 to 20:53, there were 7 waits: five of 21 to 23 s, which were this measurement alone, and two real ones of 85 s and 555 s. So about 2.5 minutes of each gate go by for nothing.

## Instructions
1. The queue keeps the measurement of the last 20 s in its folder. Whoever waits or runs under heavy.mjs writes it.
2. A run with `--train` starts at once when that measurement is recent and says that enough is idle. When there is no recent one, it measures as today.
3. A start changes what is idle: a measurement from before the last start does not count for the next one.
4. Other runs measure as today.

## Acceptance criteria
- [ ] A row for each side: a recent good measurement; a recent bad one; an old one; none; one that cannot be read; one from before the last start
- [ ] A run without `--train` measures as before
- [ ] The waits of one gate, before and after, are in the handoff

## Handoff log

### 2026-12-30T13:07Z · obj-O3 (a091-successor-2) · todo → claimed
- Written before on the O3 stack; that is on main since 68ecc86b5. Branch `tsl/T-P6-656-on-main`.

### 2026-12-30T14:09Z · obj-O7-rev-421 · claimed → dropped
- Overtaken by T-P6-703, decided by the coordinator: a landing no longer looks at the processor, so it has nothing to measure.
- The work was finished and reviewed (`tsl/T-P6-656-reviewed`, 81afd12d2), and it does not land by itself. T-P6-703 takes its code and its rows over: the kept readings now spare every other run the 20 s, and a landing sees the free memory of the last 20 s at its first look.
