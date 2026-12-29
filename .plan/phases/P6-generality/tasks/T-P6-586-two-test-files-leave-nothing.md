---
id: T-P6-586
title: "Two test files leave a variable and a property to the next files of their worker"
phase: P6
lane: process
status: done
owner: obj-O2
claimed_at: 2026-12-29T00:12Z
size: S
priority: normal
depends_on: [T-P6-581]
human_gate: null
touches:
  - "packages/drt/test/tsrunner.test.ts"
  - "tests/step-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-586 — Two test files leave nothing behind

> **Filed 2026-12-29T00:12Z under PROTOCOL §16** by obj-O2. Found by ab8aa09ce4c03d8c2 in the review of T-P6-581.

## Goal
These two files change nothing for the files that follow them in one worker (`isolate: false`).

## Why
- `tests/step-record.test.ts` sets `GIT_CEILING_DIRECTORIES` when it is loaded and does not take it back, so each git that a later file starts gets it.
- `withoutReading` of `packages/drt/test/tsrunner.test.ts` deletes `Worker.prototype.cpuUsage` and puts it back by assignment: it is enumerable then.
- No row is known that sees either.

## Instructions
1. The variable is put back in an `afterAll`, the property with its descriptor.

## Acceptance criteria
- [x] A probe file after each of them in one worker is red before and green after
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T00:12Z · obj-O2 · filed → review
- Branch `tsl/T-P6-586-leaves-nothing`. The probe is not committed. Before: `Object.keys(Worker.prototype)` was `[ 'cpuUsage' ]` after tsrunner, and the variable named the folder of step-record. After: both green, 166 of 166 and 139 of 139 with the probe. The probe of step-record has to be in the project `spawning`: a file of another project gets another worker, and a first probe there was green with the old code.
- Node 26.13.0 only. `tsc` 0.

### 2026-12-29T00:15Z · obj-O7-rev-421 · review → done
- Verdict: APPROVED at d22f1b79b, the whole diff read. The other place in `tsrunner.test.ts` that replaces `cpuUsage` assigns to a member that is there, which keeps its descriptor.
- Run by me: `tsrunner` and then a probe of my own in one worker (`Object.keys(Worker.prototype)` is empty, `cpuUsage` is a function), 166 of 166; `step-record` 138 of 138; `--touches-diff` ok. The probe after `step-record` and the red runs with the old code are the author's.
- `pnpm check` is deferred to the sentinel (PROTOCOL §9.2); it has not run on this branch.
