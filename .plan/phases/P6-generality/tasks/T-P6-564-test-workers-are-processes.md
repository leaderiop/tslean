---
id: T-P6-564
title: "All test workers of a check are threads of one process and wait for its memory lock: the spawning files get processes"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-28T20:21Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/drt/test/run.test.ts"
  - "packages/translate/test/scale-translate.test.ts"
  - "packages/translate/test/concatenation-of-many-parts.test.ts"
  - "packages/front/test/specs-wiring.test.ts"
  - "packages/front/test/scale-sweep.test.ts"
  - "tests/support/reuse-repository.ts"
  - "tests/test-reuse.test.ts"
  - "tests/test-record.test.ts"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/test-record.mjs"
  - "vitest.config.ts"
  - "tests/vitest-projects.test.ts"
  - "tests/gates-on-the-repository.test.ts"
  - "scripts/check-steps/README.md"
kpis: []
adrs: []
evidence: []
---

# T-P6-564 — Test workers that are processes

> **Filed 2026-12-28T20:21Z under PROTOCOL §16** (O3) by obj-O3-375, on the coordinator's order. main is red mainly for this.

## Goal
A test file takes about as long in a full check as it does alone.

## Why
`packages/cli/test/drt-primitive-unions.test.ts` takes 131 s alone; in four full checks of 2026-12-28 it took 148, 447, 680 and over 900 s. The same commits, so not the code. Proven so far:
- Not the tracer: in these checks every file ran in vitest, whose process has none.
- The file starts 2,520 threads, one after the other (T-P6-565). All workers of vitest are threads of one process too, and starting a thread maps and unmaps memory under a lock of the process. In samples of the running check more of its threads waited for that lock than ran; in the file alone none did.
- The same thread starts, 8 lanes at once: 108 and 77 ms each in one process, 57 and 46 ms in eight.
- Not proven yet when this was filed: that the lock explains the whole factor of 3 to 7.

## Instructions
1. Compare `threads` and `forks` with real files, the same number of workers and `isolate: false`: wall time, processor seconds, memory, and the time of each file.
2. When processes are not worse in total, a whole project of `vitest.config.ts` gets them, never a list of files written by hand. `unit` may stay on threads; the measurement decides.
3. Name what a test could rely on that is not the same in a process: `process.chdir`, `process.exit`, exit listeners, signals, `TZ`, `isMainThread`, the processor time of the process. Look at each use in the test files.
4. Say which records of `test-record` end by the change.

## Acceptance criteria
- [ ] The numbers of instruction 1 are in the handoff, with the load at the time
- [ ] A row holds the pool of each project, and the reason stands beside the setting
- [ ] The files that use what instruction 3 names are green in processes
- [ ] No limit of time is higher than before
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
