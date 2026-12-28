---
id: T-P6-519
title: "One comment line in the front end costs a full check 6,176 processor seconds and 689 s"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P6-493]
human_gate: null
touches:
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/step-lanes.mjs"
  - "scripts/lib/step-record.mjs"
  - "scripts/run-check.mjs"
  - "packages/cli/test/library-takes-no-part.test.ts"
  - "packages/cli/test/verdict.test.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/front/test/scale-sweep.test.ts"
  - "packages/translate/test/unsound-programs.test.ts"
  - "tests/step-lanes.test.ts"
  - "tests/step-record.test.ts"
  - "tests/test-reuse.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-519 — One comment line in the front end costs a full check 6,176 processor seconds and 689 s

> **Filed 2026-12-28T14:34Z under PROTOCOL §16** (O3) by obj-O3-rev-409, on the coordinator's order. It takes over the two criteria of time that T-P6-493 leaves open. **For obj-O3-rev-409, after the landing of T-P6-493.**

## Goal
A full check after a small change of the front end takes clearly fewer processor seconds, and less time; one in which nothing changed takes less than 60 s. No check looks at less than before. Processor seconds count for more than wall time.

## Why
Measured on 5b6e18581 (T-P6-493 with T-P6-506 and T-P6-499), profile `ci`, 2026-12-28 15:19 to 15:32 local, green both times, no other run of ours on the machine; other users had some:

| | nothing changed | one comment line at the end of `packages/front/src/lower/expr/call.ts` |
| --- | --- | --- |
| wall time | 102 s, 20 s of it in the queue | 689 s, 21 s of it in the queue |
| processor seconds of the check (`/usr/bin/time`) | 248 | 6,176 |
| test files reused, alone, in vitest | 1,027, 2, 13 | 648, 383, 11 |
| steps reused | 8 | 2 |
| longest steps | vitest 49 s, extraction-dashboard 9 s, 76-lake-proofs 8 s | vitest 572 s, 89-generality-proofs 81 s, 71-census-freshness 60 s, 88-census-generality-fresh 60 s, 81-lean-scenarios 57 s |

- The 470 s of T-P6-493 came from another change: 182 files ran alone there, 1,140 s added up; here 383, 4,266 s added up. The two numbers cannot be compared.
- The check used about 9 of 32 processors in the mean. `run-check.mjs` gives the reuse the number of vitest workers, 8 here. It starts the longest files first already.
- Longest files: library-takes-no-part 413 s, verdict 241 s, scale-sweep 195 s, unsound-programs 161 s, analyze-lean-replay 156 s. The first is a floor for the phase.
- Of the 383 files, 283 are of `packages/front` (1,723 s) and 32 of `packages/cli` (1,635 s).
- **Imports** (counted by a6787355dd8cca3ec with `loadedBy` of `scripts/lib/module-loads.mjs`, no run): 346 of 1,032 test files reach `call.ts` at 0bd574d90, and 336 of 1,033 with T-P6-371 at b742eb281; of `packages/front` 283 and 274. So the end of the cycle changes almost nothing here. It is a lower bound: 354 of the other files (364 after) name a module only when they run, or start a program of their own. The two bases differ a little.

## Instructions
1. **The processors.** Measure first which limit holds: 8 files at a time, memory, the queue, or long files at the end. Then a number of files that follows idle processor and memory in place of the fixed 8, the longest first.
2. **The floor.** For each of the five longest files: look first at what it does twice or more, also what another file does too. A file is split only after that.
3. **The files concerned.** How many of the 383 files does the change really concern, and which import brings in the others? Count from the records and the imports, without a run. T-P6-371 (the cycle of 19 files) does not lower the number much, see above: look for what does.
4. **The steps.** What keeps 71, 81, 88 and 89 from reuse for such a change?
5. A repair that saves processor seconds comes before one that only saves time.

## Acceptance criteria
- [ ] Two full checks of one commit on a quiet computer: the second takes less than 60 s (from T-P6-493; 102 s there)
- [ ] The same line in the same file, before and after this task, on a quiet computer: wall time and processor seconds of both are in the handoff, and both are lower
- [ ] The limit that held at 9 of 32 processors is named with its measurement
- [ ] For each of the five longest files: what it did more than once, and what became of it
- [ ] The number of files that the change concerns, before and after T-P6-371, and the imports that bring in the others
- [ ] For 71, 81, 88 and 89: the input that ends the reuse, and whether the step needs it
- [ ] The number of tests is not smaller than before, and no declared input is a guess

## Out of scope
- The import cycle itself: T-P6-371

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
