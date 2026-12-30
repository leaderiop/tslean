---
id: T-P6-714
title: "A test file that runs alone ends only when its output has been handed over: a green run was red because its totals were lost"
phase: P6
lane: process
status: in-progress
owner: obj-O7-rev-421
claimed_at: 2026-12-30T16:10Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/test-record-run.mjs"
  - "tests/test-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-714 — A run alone hands over all its output

> **Filed 2026-12-30T16:10Z under PROTOCOL §16** (O7) on the coordinator's order. Built after T-P6-709.

## Goal
The end of a run that is alone never loses a line, however late its reader is.

## Why
`packages/front/test/held-early.test.ts` was red twice on 2026-12-30, at 05:13 (92ec3330) and 16:58 (726c20d4a), local time: every line that came was green, and the totals were missing. For the second the exit code is kept too: 0.

- The script ends with `process.exit(green ? 0 : 1)`. Code 0 therefore says that every test had passed and the totals had been printed. An unfinished `await` at the end would give code 13.
- `execFile` gives the run a socket for its output. The kernel counts a short line there as much more than its length, so the socket is full after about 170 of vitest's lines. What does not fit waits inside Node, and `process.exit` throws it away.
- Reproduced without vitest: 401 short lines, then `process.exit(0)`. With a reader held for 1.5 s, 171 lines arrived, three times of three, with code 0 and without totals. Both kept outputs also stop after 171 lines with a tick, at different tests. With a reader that was not held on purpose it happened in one of three runs.
- When the script waits for its output first, all 401 lines arrived, six times of six.

It meets this file because it prints far more lines than most at its end, one for each slow test, and a busy machine makes more tests slow and the reader late.

## Scope
1. `scripts/lib/test-record-run.mjs` waits until its output has been handed over, and then exits.
2. A reader that never reads is not waited for longer than the limit of the run, and one that has gone does not make a red run green.

## What applies
- The script is a part of every key, so the change ends all kept records once. It lands together with T-P6-712, which does the same.

## Acceptance criteria
- [ ] A row with the real script and a test file of many slow tests, whose reader is held: all lines and the totals are there. It is red without the change.
- [ ] A row: a red run stays red when its reader is late.
