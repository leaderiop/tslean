---
id: T-P6-638
title: "A remembered \"red alone\" ends when a file that the red run read has changed"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-29T16:24Z
size: S
priority: normal
depends_on: [T-P6-622]
human_gate: null
touches:
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/test-reuse.test.ts"
  - "tests/test-record.test.ts"
  - "tests/declared-inputs.test.ts"
  - ".plan/phases/P6-generality/tasks/T-P6-622-tests-that-ran-twice-or-for-nothing.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-638 — A remembered "red alone" ends with its inputs

> **Filed and claimed 2026-12-29 under PROTOCOL §16** (O3) by a091-successor-2 on the coordinator's order, found while the causes of three red files of T-P6-622 were looked for.

## Goal
A file that was red alone and green in vitest is tried alone again as soon as a file that the red run read has changed, by the same inputs that end a kept green result.

## Why
The record of such a file names the test file only (`looks: [file]`). So a repair of the script under test does not end it: later checks say "red alone, green in vitest" for up to 3 days without a run, and the file runs in vitest without a record. For `check-order` this was read as a new red run (handoff of T-P6-622).

## Read first
- T-P6-417 and its "Not covered"; `settle` in `scripts/lib/test-reuse.mjs`; `measure` in `scripts/lib/test-record.mjs`; `measureInView` in `scripts/lib/declared-inputs.mjs`

## Instructions
1. Red first: the two rows below.
2. The red answer of a measured run names what it read; the record of the remembered verdict holds that, with the inputs as they were at the red run and not at the end of the check.
3. When one of them changed while the red run went on, nothing is remembered.
4. In the same branch, after T-P6-622 is on main: correct the sentence of its handoff about `check-order`. The red runs of `memory-scope` at d7ad5ec5d and b3f62088c stay named there as not explained.

## Acceptance criteria
- [ ] A row where the repaired script ends the verdict, and one where an unrelated file does not
- [ ] A script that is repaired between the red run and the end of the check ends it too
- [ ] The 3 days stay as the upper limit
- [ ] The handoff of T-P6-622 is corrected
- [ ] The handoff says whether the landing ends the kept results of the machine

## Handoff log
