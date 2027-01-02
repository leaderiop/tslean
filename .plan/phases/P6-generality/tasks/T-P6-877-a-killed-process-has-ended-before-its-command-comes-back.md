---
id: T-P6-877
title: "What a command had started has ended when `runCommand` comes back, and not only lost its mark"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2027-01-02T06:27Z
size: S
priority: normal
depends_on: [T-P6-869]
human_gate: null
touches:
  - "tests/support/command-family.mjs"
  - "tests/support/command-family.d.mts"
  - "tests/support/command-watch.mjs"
  - "tests/support/run-command.mjs"
  - "tests/run-command.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-877 — A process without its mark is not yet a process that has ended

> **Filed 2027-01-02 under PROTOCOL §16** (O3) by obj-O7-rev-421, by order of the coordinator. Reviewer: a92d7a85af4dcdf1b.

## Goal
When `runCommand` throws, each process that it killed has ended. One that has not after the limit is named.

## Why
In the check before the push of main (Ubuntu box, 07528d2d5), two rows of `tests/run-command.test.ts` were red, once each in two runs: "a child whose parent has ended by itself and that holds the output open" and "a child that leads a session of its own". The child was still alive right after `runCommand` had come back.

A killed process gives up its memory before it ends. Then `/proc/<pid>/environ` has no mark any more, while the state is not yet `Z`. The coordinator measured 35 of 150 killed Nodes so, for up to 12.3 ms at a load of 65. `endFamily` waited until nothing had the mark. The code was like this before T-P6-869.

## Instructions
1. After `SIGKILL`, wait for the processes themselves: gone, in state `Z` or `X`, or another process under the number (another start time). The upper limit stays. What is left at its end is said.
2. Look whether the first loop misses a process for the same reason, and whether another helper waits by a mark.
3. Rows through a seam that gives the states of a process in order. No sleep and no higher number.

## Acceptance criteria
- [ ] A row that fails every time without step 1
- [ ] A row for what is left at the limit
- [ ] Step 2 has its answer in the handoff entry, and a row where the code changes
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A process whose environment was emptied and whose parent has ended: it has no mark, and nothing says whose it is.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
