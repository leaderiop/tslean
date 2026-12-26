---
id: T-P6-374
title: "Know which test files a change can affect: results per test file, in shadow mode"
phase: P6
lane: process
status: in-progress
owner: wf198-impl-T-P6-374
claimed_at: 2026-12-26T18:09Z
size: L
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/test-record.mjs"
  - "scripts/test-record.mjs"
  - "scripts/lib/test-record-run.mjs"
  - "scripts/lib/test-record-clock.mjs"
  - "scripts/lib/test-record-trace.c"
  - "tests/test-record.test.ts"
  - ".plan/reports/P6-test-record-shadow.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-374 — Know which test files a change can affect: results per test file, in shadow mode

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
For each test file there is a key made of everything it can read. In shadow mode every test still runs, and the tool reports what it would have skipped and whether that was right.

## Why
Replayed on 168 tasks, deciding per test file runs 58 % of the test time instead of 100 %, and 45 % with the recorded TSIR. A key that misses an input would hide a failure, so the proof comes before the saving.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Start from `scripts/lib/suite-record.mjs`: same environment part, same rules for what is never recorded, one key per file instead of per suite.
2. Inputs by static import graph, plus the files the test really opened (measure on a run: a hook on `fs`, and the arguments of child processes). A test that starts a process or lists a folder gets the whole of that folder, or no key.
3. Look at tests that read other tests' sources, `git`, the clock, the network or the environment: no key unless proved harmless.
4. Replay the last 100 merges and all red runs of the sentinel: for each, would the red file have been skipped?
5. Red results are never kept.

## Acceptance criteria
- [ ] Zero wrong skips over the replay and over 200 hand-made one-line changes in source, fixture, Lean and config files
- [ ] Share of test time skipped, by package, in the report
- [ ] Making the keys for all files takes under 10 s
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
