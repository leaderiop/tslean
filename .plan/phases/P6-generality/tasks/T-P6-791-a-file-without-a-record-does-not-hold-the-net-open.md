---
id: T-P6-791
title: "A test file without a usable record does not hold the net open, and each run names its worktree"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-31T19:40Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/net.mjs"
  - "scripts/lib/net.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/heavy.mjs"
  - "scripts/low.mjs"
  - "tests/net.test.ts"
  - "tests/test-reuse.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "tests/memory-scope.test.ts"
  - "tests/source-rows-guard.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-791 — A test file without a usable record does not hold the net open, and each run names its worktree

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order after the count of this day.

## Goal

The net of T-P6-749 can be full, so that main's check reuses the records again; and the journal says which worktree a run belongs to.

## Why

The net has never been full. Four test files (`analyze-module-form`, `drt-module-form`, `emitted-form`, `written-export`) read `node_modules/.pnpm-workspace-state-v1.json`, which holds the path of the worktree and a time, so no record of another worktree counts in that of the net. Eight more read `.plan`, which changes with nearly every commit. Such a file kept the net open, and an open net makes every check of main run everything, six hours after the last such check: 34,000 s of processor time instead of about 3,300.

A file without a usable record runs in every check that reuses, so no record of it goes uncompared.

## Plan

1. A file without a usable record is no longer open. It still is when its record was wrong, when a run that did it again has not ended green, and when its record is too old.
2. The net names each such file with the reason. More of them than `MAX_WITHOUT_RECORD` hold it open.
3. The scope of a run has the name of its worktree in its description, beside the command.

Nothing about the reuse changes: `.pnpm-workspace-state-v1.json` stays an input. `scripts/lib/test-record.mjs` and `record-key.mjs` are not touched, since each record has their text in its key.

## Acceptance

- [ ] A test shows that a file without a usable record runs in every check that reuses, that of a gate and that of main, while the net is full
- [ ] A test shows that a file whose comparison or record is too old, or whose record was wrong, holds the net open
- [ ] The net names the files without a record and the reason; one more than the limit holds it open
- [ ] The description of a scope names the worktree and the command

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
