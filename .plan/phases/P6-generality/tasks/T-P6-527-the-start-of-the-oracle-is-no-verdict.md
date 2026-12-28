---
id: T-P6-527
title: "An oracle that starts slowly is not reported as a program without an end"
phase: P6
lane: drt
status: claimed
owner: obj-O2
claimed_at: 2026-12-28T16:53Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/drt/src/run.ts"
  - "packages/drt/src/given-time.ts"
  - "packages/drt/test/endless-cases.test.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/test/probe.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/changes/CCR-EL-527.md"
  - ".plan/phases/P6-generality/tasks/T-P6-525-two-drt-rows-under-load.md"
  - "packages/drt/src/effect-gate.ts"
  - "packages/drt/test/starved-worker.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-527 — The start of the oracle is no part of a verdict

> **Filed 2026-12-28T16:33Z under PROTOCOL §16** by obj-O2, on the coordinator's order, a slice of O9, from T-P6-525. Critical-path since 2026-12-28T16:53Z, on the coordinator's order: the row "a declaration with more cases stopped early than its pin fails" of `drt-gate.test.ts` was red in the full check of 41d47a934, probably because the closing synchronization request of a chunk paid for the start of a new oracle. That request belongs to this task.

## Goal
The report of `ts-lean drt` never counts a fast case as one without an end because the oracle was slow to start.

## Why
Read in the code, not run yet:
- After three confirmed cases without an end, the other cases of a function get the short limit, a tenth of `--timeout`, and no second try. Before such a case the oracle has to answer a request once, so that its start does not count.
- That request has the full limit. When it is not answered in time, `OracleProcess` gives up asking (`warmable = false`), and the start counts for the short case after all. The case is then counted as cut short, without an end.
- With the real `tsl-oracle`, 20 starts each, the processor time at the first answer was at the median 50 ms and at most 310 from a process of 147 MB, and at the median 140 and at most 350 from one of 2,622 MB. At the default of 5000 ms this does not matter. At `--timeout 100` the first request timed out in 2 and 8 of 20.

## Instructions
1. First show it, with a real run: a function with three cases without an end and fast ones after them, `--timeout 100`, from a large process. Or show by the code that it cannot happen; then close the task with the reason.
2. When it is real, repair the meaning, not the limit: an oracle that has not answered its first request in time "did not start in time", with a time of its own for the start, and no case is judged by it.
3. The least value of `--timeout` stays 100: users may pass what they pass today.
4. Look at the first request with the full limit too: there the start counts as well, but the case is tried again with six times the limit.
5. When the report or its meaning changes, write a `spec/changes/CCR-EL-nnn.md` for EL-COMP-009.

## Acceptance criteria
- [ ] A run, or the reading of the code, says whether a fast case can be counted as one without an end
- [ ] When it can: a row with an oracle that starts slowly, red before the repair, in which no case is judged by the start
- [ ] When it can: a case that has no end is still reported as one
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
