---
id: T-P6-444
title: "One run can take the memory of the whole machine, and the kernel then stops what it likes: every run of the queue has a limit of its own and dies alone"
phase: P6
lane: process
status: review
owner: obj-O3-375
claimed_at: 2026-12-27T22:23Z
size: M
priority: critical-path
depends_on: [T-P6-433]
human_gate: null
touches:
  - "scripts/heavy.mjs"
  - "scripts/run-check.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/lib/record-key.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/test-record.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/known-failures.mjs"
  - "scripts/lib/live-reporter.mjs"
  - "scripts/check-steps/README.md"
  - "tests/memory-scope.test.ts"
  - "tests/suite-record.test.ts"
  - "tests/test-reuse.test.ts"
  - ".plan/PROTOCOL.md"
  - "fixtures/README.md"
  - "packages/translate/test/recorded-tsir.test.ts"
  - "packages/translate/test/support/recorded-program.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/test-record.test.ts"
  - "vitest.config.ts"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/declared-inputs.test.ts"
  - "tests/support/user-systemd.ts"
  - "tests/test-reuse-during.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-444 — A run dies alone at its memory limit

> **Filed 2026-12-27T22:23Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A run that takes more memory than its kind ever needs ends red by itself and says why. Every run beside it goes on.

## Why
On 2026-12-27 at 23:20:27 the kernel killed one node process that held 56.8 GiB (59,534,224 kB). The machine has 93 GiB. The load was above 200 for some minutes and every other run suffered.

## Read first
- `scripts/heavy.mjs`, `scripts/lib/check-slots.mjs`, the part "Memory" of `scripts/check-steps/README.md`, the handoff of T-P6-433.

## Instructions
1. Measure the peak of each kind of run first. `heavy.mjs` starts each run in a scope of its own (`systemd-run --user --scope`) with a limit on memory and on swap above that peak. Where no scope can be made, a watch on the memory of the process group does it, and the run says which of the two it has.
2. A run that dies this way is red with one plain line: the limit, the peak and the test files that were live. It is never green, never recorded, and never "no result".
3. The peak of memory of each test file goes into its record.
4. The findings on single steps and on a stopped gate moved to T-P6-447.
5. The README names what still has no limit.

## Acceptance criteria
- [ ] Red rows: a process above its limit dies alone, and a second run beside it ends normally; with a scope and with the watch
- [ ] Rows: no record and no green for a run that died; the line names limit, peak and live files
- [ ] Hand mutants of each
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T00:35Z · obj-O3-375 · claimed → review
- Did: `heavy.mjs` starts each run in a scope of systemd of its own, with 16 GiB for a suite and 40 for a full check and no swap; without systemd a watch on the process group does it, and the start line says which (`scripts/lib/memory-scope.mjs`). `pnpm check` without `heavy.mjs` enters a scope when it takes its slot. A run that dies of its memory ends with 137, has no record, and names the limit, the peak and the test files that were live.
- Did, on the coordinator's order: a test file or a step that was live when the kernel ended a process of the run for memory keeps no green record, whichever way the run was started. When the live files cannot be told, no file of that run keeps one, and the output says why (`harmSince`, "no record: <reason>").
- Did: the peak of each file that ran alone is in its record.
- Peaks: the table in `scripts/check-steps/README.md`, all by reading runs that were needed anyway, but for `packages/translate` with `TMPDIR` unset, which ran for this: 4.6 GiB counted of the 16 allowed, 3.5 held, exit 0, 5,022 tests, 583 s. The highest is 46 % of its limit, so 16 and 40 stay.
- Probes: 12 hand mutants of the gap with the records, all killed; those of the first part and of the join with T-P6-416 are in the review entry.
- Flakes: one row over its time limit at a load of about 110, green alone.
- Deviations: 1. Acceptance names a second run beside the one that dies; the row uses small limits, not 16 GiB. 2. The peaks are of single runs, not the highest of many.
- Open: `nice` does not count between two scopes (README, "Who shares the processor with whom"); T-P6-447 takes it. What has no limit still stands in the README.
- Next: this branch lands with T-P6-416 below it, after T-P6-431, which is on `main`.
