---
id: T-P6-693
title: "The kept output of a test file that was red alone says how its process ended"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-30T11:37Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/test-record.mjs"
  - "scripts/test-record.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/test-record.test.ts"
  - "tests/test-reuse.test.ts"
  - "tests/declared-inputs.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-693 — A red record keeps how the run ended

> **Filed 2026-12-30T11:12Z under PROTOCOL §16** (O3) by landing place 1 on the coordinator's order.

## Goal
Who reads the kept output of a file that was red alone sees whether a test failed, the process ended with an exit code, or a signal ended it.

## Why
`packages/front/test/held-early.test.ts` was red alone at 92ec3330a (2026-12-30, 05:13:57 to 05:17:09), with a load of 57 to 85. The kept output shows all 277 tests passed. It has neither the totals of vitest nor the line of counts that `scripts/lib/test-record-run.mjs` prints last, so the process ended before them. The second run, in vitest, was green, and so were four new runs alone at ef4a9523b.

What ended it is not known. The journal has no process ended for memory and no crash dump of node in that minute. `runAlone` knows the status (`ended`, 128 and the number of the signal under the tracer), but neither `measure` nor `measureInView` hands it on, and `keepRedOutput` does not write it.

## Instructions
1. `measure` and `measureInView` hand on `ended` of the red run, and `keepRedOutput` writes it into the head of the file: the exit code, or the signal by its name.
2. When the line of counts is missing, the head and the line in the log say so: the run broke off, and no test is named as failed.
3. The verdict stays as it is: a run without its counts is red.

## Acceptance criteria
- [ ] A row for each: a failed test, an exit code without the counts, and a signal; each is red without the change
- [ ] A run that broke off is still red
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
