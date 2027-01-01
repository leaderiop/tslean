---
id: T-P6-851
title: "The tests that ask the compiler about many programs write few files"
phase: P6
lane: process
status: claimed
owner: obj-O1
claimed_at: 2027-01-01T18:45Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/test/another-program.test.ts"
  - "packages/front/test/changed-built-in-table.test.ts"
  - "packages/front/test/support/programs-in-memory.ts"
  - "packages/front/test/support/kept-checker.ts"
  - "packages/front/test/programs-in-memory.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-851 — The tests that ask the compiler about many programs write few files

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by obj-O1, by order of the coordinator.

## Goal

`packages/front/test/another-program.test.ts` and `changed-built-in-table.test.ts` ask about the same programs in the same rows, and write far fewer files.

## Why

another-program.test.ts took 1,182 s in the gate of place 2 and 472 s at place 1, nearly all of the clock of the front suite (1,374 s). Two rows passed their limit of 120 s only in the repeat without the recorder. It writes and deletes thousands of small files, and the recorder stops the process at each call for a file. changed-built-in-table.test.ts pays the same in its clean-up hook.

## Plan

1. One folder per test file, with the fixed part written once.
2. Programs given to the checker from memory, where the row is not about the disk.
3. Splitting a file only where it is still long after that.
4. No row goes, and no limit is raised.

## Acceptance

- [ ] The same rows and the same programs; the files written, before and after
- [ ] Clock and processor seconds before and after, with the recorder and without, three pairs at a load under 40
- [ ] Where the time goes under the recorder
- [ ] The ten test files of the front end with the most file writes
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
