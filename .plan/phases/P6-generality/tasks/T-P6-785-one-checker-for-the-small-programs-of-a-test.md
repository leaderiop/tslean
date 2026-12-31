---
id: T-P6-785
title: "The long front tests open their small programs in one checker, and the longest are several files"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-31T16:14Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/test/changed-built-in.test.ts"
  - "packages/front/test/changed-built-in-table.test.ts"
  - "packages/front/test/changed-built-in-reads.test.ts"
  - "packages/front/test/changed-built-in-code.test.ts"
  - "packages/front/test/changed-built-in-uses.test.ts"
  - "packages/front/test/support/changed-built-in-project.ts"
  - "packages/front/test/changed-node-globals.test.ts"
  - "packages/front/test/code-out-of-a-package.test.ts"
  - "packages/front/test/exports-object.test.ts"
  - "packages/front/test/function-through-a-key.test.ts"
  - "packages/front/test/held-early.test.ts"
  - "packages/front/test/import-cycles.test.ts"
  - "packages/front/test/imported-files.test.ts"
  - "packages/front/test/keyed-reads-of-the-project.test.ts"
  - "packages/front/test/members-handed-on.test.ts"
  - "packages/front/test/module-state-package.test.ts"
  - "packages/front/test/node-modules-that-run-code.test.ts"
  - "packages/front/test/script-files.test.ts"
  - "packages/front/test/shown-target.test.ts"
  - "packages/front/test/types-that-lie.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/lower-panic-queries*.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "scripts/lib/stress-lane.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-785 — The long front tests open their small programs in one checker, and the longest are several files

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order: `changed-built-in.test.ts` holds up every round whose change touches the front end.

## Goal

No round waits for one long front test while processors are free, and the processor time of all of them together falls.

## Why

`packages/front/test/changed-built-in.test.ts` has 983 rows and took 410 to 768 s in every run of the logs. Each row writes a program of two or three lines and starts a TypeScript process for it, which reads the whole library again: about 0.2 s of processor time for a row, 35 ms of them ours. `shareChecker()` (T-P6-477) keeps one process for such a file, and this file and 15 like it do not call it.

`lower-panic-queries.test.ts` has the shared process. Its 530 faulted runs are each a whole lowering of the fixture (about 1.2 s under load), so only a split helps there.

## Plan

1. `shareChecker()` in the files that write many small programs and start no checker themselves.
2. What is still long is split along its own groups. No row is lost.
3. A split that raises the processor time in all by more than about 10 % is not made.

`packages/front/test/support/lower-panic-sweep.ts` is also in the `touches` of T-P6-312, T-P6-537 and T-P6-779. This task changes only its list of files and the function that divides the rows among them (`SHARDS`, `shardOf`), and no fixture row.

## Acceptance

- [ ] Processor seconds in all and the longest part, before and after, measured on one tree with and without the sharing
- [ ] The number and the names of the tests are the same before and after
- [ ] The answers are the same with a process for each program (`TSL_TEST_FRESH=1`)
- [ ] Every list that names a file follows; `gate-readers` green

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
