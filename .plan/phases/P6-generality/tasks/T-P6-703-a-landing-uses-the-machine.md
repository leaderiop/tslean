---
id: T-P6-703
title: "A landing uses the machine: the longest suites first, eight files at a time, no wait for an idle processor"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-30T13:58Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/gate-together.mjs"
  - "scripts/heavy.mjs"
  - "scripts/run-check.mjs"
  - "scripts/check-gate-readers.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/check-steps/README.md"
  - ".plan/PROTOCOL.md"
  - "tests/gate.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/memory-scope.test.ts"
  - "tests/support/gate-world.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-703 — A landing uses the machine

> **Filed 2026-12-30T13:58Z under PROTOCOL §16** (O7, O3) on the coordinator's order.

## Goal
A landing in which every suite runs takes about 40 minutes and not an hour, with the same checks.

## Why
Measured on 2026-12-30, landing place 1, 14:11 to 15:00 local time, all suites with 4 files at a time. No part used more than 3.6 of 32 processors:

| part | waited | ran | processors |
|---|---|---|---|
| translate | 355 s | 874 s | 2.8 |
| data-readers | 51 s | 778 s | 2.7 |
| support-readers | 55 s | 569 s | 3.2 |
| drt | 107 s | 366 s | 3.6 |
| cli | 231 s | began at 14:26 | 3.3 to 3.6 |
| front | 84 s | began at 14:39 | 2.7 to 3.4 |

The gate held itself back. It has three places for suites with four files each, and it begins with the short ones, so `cli` and `front`, the two longest, begin last. Before each start it waits until a quarter of the processor was idle for 20 s, and 40 s after the start before. Its groups waited 14 to 22 % of the time for a processor.

Computed from the recorded times of the test files, three places, at most 12 GiB for each suite (the same computation gave 1,571 s for `translate`, measured 1,608 s, and 1,555 s for `data-readers`, measured 1,561 s):

| order | 4 files | 8 files |
|---|---|---|
| short ones first (now) | 61 min | 49 min |
| the two longest first | 51 min | 40 min |

## Instructions
Each part is a commit of its own.
1. Order: two places take the longest suite that waits, the third the shortest. What goes red most often and is short stays in front of all.
2. `front`, `translate` and `drt` have 8 files at a time in a landing, and in no other run.
3. A landing is a gate with `--merge`. Only its runs have the full weight and go before others. What `--only` or a gate without `--merge` starts stands back like any run of a task.
4. A landing does not wait for an idle processor, nor 40 s after another start. It waits for memory, which counts what a suite with 8 files needs.
5. `cli` gets 8 files at a time after T-P6-587, which keeps its large files apart.

No file whose text is in the key of a test record changes.

## The full check of main
It has the same two questions. To be computed here from its logs: what the order and the number of files would win.

## Acceptance criteria
- [ ] Rows for the order, the number of files, the weight and the guard, each red without its part
- [ ] One real gate before and one after, with wait, time and processors of each part
- [ ] The computed gain for the full check of main stands in this file
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Risks
- Eight files are assumed to be as fast as four, on 16 cores with two threads each.
- A wider landing leaves less for the runs of agents.
- A red `drt` or `translate` can show later than now.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
