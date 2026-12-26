---
id: T-P6-376
title: "Run the 11 stress-test files in a lane of their own"
phase: P6
lane: process
status: in-progress
owner: wf198-impl-T-P6-376
claimed_at: 2026-12-26T18:11Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "vitest.config.ts"
  - "scripts/heavy.mjs"
  - "tests/vitest-projects.test.ts"
  - ".plan/PROTOCOL.md"
  - "scripts/lib/stress-lane.mjs"
  - "scripts/lib/suite-record.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/check-steps/README.md"
  - "tests/stress-lane.test.ts"
  - "tests/suite-record.test.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/check-slots.test.ts"
  - "tests/longest-first-order.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-376 — Run the 11 stress-test files in a lane of their own

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
The sweep, panic and scale tests run beside the others, as often as today, and nobody waits for them first.

## Why
11 files use 2,006 of 8,863 processor seconds of a full check.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. The full check of main keeps every one of them, unchanged. Only the package suite of the pre-merge gate splits in two parts with two results.
2. A reviewer may merge when the first part is green and the change touches nothing the stress tests aim at; the second part continues and its red result is handled like a red main (§9.2). Write the rule for which changes must wait for both.
3. First look whether a sweep repeats work: the same extraction made many times in one process is a finding of its own.

## Acceptance criteria
- [ ] The same tests and the same number of cases run per full check
- [ ] The time of the first part of the front suite before and after is in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
