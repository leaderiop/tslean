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
  - "scripts/lib/gate-rebase.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/check-steps/README.md"
  - ".plan/PROTOCOL.md"
  - "tests/gate.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/gate-merge.test.ts"
  - "tests/gate-landed-before.test.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/memory-scope.test.ts"
  - "tests/test-reuse-during.test.ts"
  - "tests/support/gate-world.ts"
  - "vitest.config.ts"
  - "tests/gates-on-the-repository.test.ts"
  - "packages/smt/test/support/solver-bound.ts"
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
| cli | 231 s | with the wait 2,468 s | 3.3 to 3.6 |
| front | 84 s | with the wait 1,906 s | 2.7 to 3.4 |
| script-tests | not in the queue | 1,803 s | 2.5 |

The gate took 60 minutes, 14:11:10 to 15:11:34, with the full check of main beside it. That is the "before".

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
3. Only the runs of a landing have the full weight and go before others: those of a gate that judges a whole change, and everything below `gate-together.mjs`. What a `gate.mjs --only` by hand starts stands back like any run of a task.
4. A landing does not wait for an idle processor, nor 40 s after another start. It waits for memory, which counts what a suite with 8 files needs.
   A full check that has waited 15 minutes goes before the landings, so it does not wait for the processor either. It gets the next place, and none of the memory that a running landing may still take.
   The kept readings of T-P6-656 (dropped) come along: every run but a landing takes the processor of the last 20 s from them, and all take the memory.
5. `cli` gets 8 files at a time after T-P6-587, which keeps its large files apart.

6. The folders `tsl-measure-<pid>-…` that killed runs left under the name from before T-P6-699 are removed too, when that process is gone.
7. A conflict of the merge in nothing but `.plan/TRACKER.md` and `.tasks/TRACKER.md` is solved: main's text of them stands, the rebase goes on, and the merge makes them again on main as it always does. Any other file in the conflict stays a refusal. (The green gate above could not merge for this.)

No file whose text is in the key of a test record changes.

## The full check of main
- Order: nothing to win. It is one run of all test files, and that takes the longest file first already.
- Number of files: it has 8. With every file run on a quiet machine (3ef05d720, 2026-12-30 05:54) the test files took 1,478 s of 26 minutes, 10,407 s if added up. Computed, and 1,301 s for the 8 of now by the same way: 867 s with 12 files, 661 s with 16, both within 30 GiB for the files. So 12 files win about 7 minutes.
- It needs T-P6-587 first: 12 of the largest files would reach 33 GiB of the limit of 40. And it runs beside two landings, so the win is there only on a machine with free processors. A measurement of 2026-12-23 found 12 files 8 % faster than 8, and two failures with 16.
- So no change here. After T-P6-587 one full check with 12 files says whether it is worth a task.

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
