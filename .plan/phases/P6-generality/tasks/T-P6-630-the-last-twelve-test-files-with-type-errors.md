---
id: T-P6-630
title: "The last twelve test files have no type error, and the list is empty"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-29T18:56Z
size: M
priority: normal
depends_on: [T-P6-629, T-P6-447, T-P6-452, T-P6-456, T-P6-512, T-P6-520, T-P6-573, T-P6-584, T-P6-587, T-P6-595, T-P6-599, T-P6-603, T-P6-613, T-P6-614, T-P6-622, T-P6-624]
human_gate: null
touches:
  - "tests/type-errors-open.json"
  - "tests/compare-outputs.test.ts"
  - "tests/gate-readers.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/memory-scope.test.ts"
  - "tests/spec-changes.test.ts"
  - "tests/step-record.test.ts"
  - "tests/test-record.test.ts"
  - "tests/test-reuse.test.ts"
  - "tests/test-reuse-modules.test.ts"
  - "tests/tsl-census-e2e.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-630 — The last twelve test files have no type error, and the list is empty

> **Filed 2026-12-29T14:12Z under PROTOCOL §16** (O3) by obj-O7-rev-421, on the coordinator's order, as the second half of T-P6-629.

## Goal
`tests/type-errors-open.json` names no file, so every test in `tests/` and `features/` says of the code only what the compiler can confirm.

## Why
T-P6-629 repaired 49 of the 61 files. The 12 that are left had 174 errors and are held by the open tasks named in `depends_on`: a repair before those have landed makes conflicts for their branches.

## Instructions
1. A file can be repaired once the tasks that hold it have landed; small portions, as in T-P6-629.
2. The type is repaired. No cast, no `any`, no comment and no `!` silences an error. `tests/support/present.ts` ends a test that reads a part of what is missing.
3. A wrong type of a script is repaired in the script, in its JSDoc or its `.d.mts`, and what the script does stays the same. Add the script to `touches` then.
4. An error that shows a test which did not test what it says is told to the coordinator on its own, and repaired in a commit of its own.

## Acceptance criteria
- [ ] The list is empty, and the check needs it no longer or says why it stays
- [ ] Every changed test file was run
- [ ] The handoff names each test that did not test what it says, or that there was none
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
