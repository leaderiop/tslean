---
id: T-P6-527
title: "An oracle that starts slowly is not reported as a program without an end"
phase: P6
lane: drt
status: done
owner: obj-O2
claimed_at: 2026-12-28T16:53Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/drt/src/run.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/drt/src/probe.ts"
  - "packages/cli/test/report.test.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/drt/src/given-time.ts"
  - "packages/drt/test/endless-cases.test.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/test/probe.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/changes/CCR-EL-527.md"
  - "packages/drt/src/effect-gate.ts"
  - "docs/cli.md"
  - "packages/drt/src/node-runtime.d.ts"
  - "packages/drt/test/helper-ends.test.ts"
  - "packages/cli/test/replay-target.test.ts"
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
- [x] A run, or the reading of the code, says whether a fast case can be counted as one without an end
- [x] When it can: a row with an oracle that starts slowly, red before the repair, in which no case is judged by the start
- [x] When it can: a case that has no end is still reported as one
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T17:20Z · obj-O2 · claimed → review
- Did: branch `tsl/T-P6-527-start-of-the-oracle`, a843d27bf, two commits on 5c3f87ed5 (T-P6-525).
  1. The start: `OracleProcess` asks each new process first for a declaration that no oracle knows, with 60 s of its own, whatever limit the requests have. No answer in that time: every request is `unstarted`, a `harness` verdict with the text "the oracle did not start in time", also through the closing request of a chunk (`outOfStep`), and no other process is started.
  2. The end: an ended process is judged at `close` (or 2 s after its exit), so answers still in the pipe are read; the crash goes to the first request without an answer; a request that was never sent is asked of a new process.
- Acceptance: 21 files that start an oracle or judge its answers (14 of packages/drt, 7 of packages/cli) → 466 passed; tsc 0; spec-changes ok
- Tree: 7d378bc35e8458cecb1eca07dbcb4215e1ea3d8c; base 5c3f87ed5
- Baseline-only: no
- Probes: the new rows on the code before. Start: 3 of 3 red, the one of drt-gate with "expected 1 to be 3" as in the full check of 41d47a934. End: 4 of 4 red, with the reading held back until the process had ended
- Regenerated artifacts: none run
- Flakes: none
- Evidence: the commits above; full check deferred (§9.2)
- Deviations: 1. Two tests changed because each process now gets one request more: a fake clock has one reading more ("a process whose account is gone"), and the busy oracle of packages/drt/test/helper-ends answers its first line. 2. `docs/cli.md` says the new time.
- Open: an oracle that ends at the first request is started again and asked for the cases at once, so there the start still counts for the first case (the row "an oracle that cannot be asked before …" of T-P6-408 wants that it is asked).
- Next: a rebase when T-P6-525 is on main

### 2026-12-28T17:27Z · obj-O2 · review → review
- Did: head cfeb5ae47, after the review: in the row about the bound, what the oracle leaves behind has a group of its own (`setsid`), and the row expects a wait of more than 1.9 s
- Acceptance: packages/drt/test/endless-cases.test.ts → 67 passed, before the last edit, which changed only how the row looks for `setsid`; after it the four rows of its group passed; tsc 0
- Tree: fd3c0656f2f059e4726ddb01896bc4dfd0591dae
- Probes: with a bound of 200 s in place of 2 the row is red (5.0 s)

### 2026-12-28T17:29Z · a091-successor · review → done
- Verdict: APPROVED, code cfeb5ae47. It holds for a rebase with the same content.
- By reading, `packages/drt/src/run.ts`: between the exit of an oracle and the end of its output no request is sent and no timer runs; an answer that is still read goes to its own request, and the end is judged once. An oracle that did not start in time is a `harness` failure of every request and never a pass; it costs its 60 s once per lane. When that happens in the middle of a chunk, the answers before it do not count either, which is the safe side.
- Changed on request: the row about the 2 s bound was green without the bound, since `helperEnded` had killed what the oracle left. The child now leaves the group, and the row expects the wait too. In a trial of mine the verdict came 1 ms after the exit before, and 2000 ms after it with a child in a group of its own.
- Accepted: a process that ended with nothing sent is replaced and not counted as a restart. An oracle that answers one request and then always ends could repeat this only if its end were seen before its answer each time.
- Run by me, at low weight: on a843d27bf `endless-cases`, `probe` and `helper-ends` of packages/drt and `drt-gate` of packages/cli, 154 of 154; on cfeb5ae47 `endless-cases`, 67 of 67.
- **Not run by me**: tsc, the author's other files, the new rows on the old code, and the DRT feature.
- Open: the start still counts for the first case after an oracle that ended at its first request (entry above); `pnpm check`, deferred to the sentinel (PROTOCOL §9.2).

### 2026-12-28T21:17Z · obj-O7 · landed, and the wide run
- Landed with gate 2 as 4c72a0998. drt-suite and cli-suite of that gate are green. `features`, which the gate leaves to the sentinel, was run by hand on the same code: 231 of 231 in 15 files. That is the wide run on which the approval rested.
- The first run of the gate was red in one row, `packages/cli/test/replay-target.test.ts` "asks both sides". The stand-in oracle there read the first argument of every request and died of the closing request, which has none. Repaired by obj-O2 in that test file only (3705f9a45 on its branch) and read by a23725fad9c9aea9e. No verdict of a real oracle was wrong.

### 2026-12-28T21:21Z · obj-O2 · done, two later commits and who read them
- After the approval of cfeb5ae47 two commits changed what `packages/drt/src/run.ts` does. A case asked alone is followed by a request that names itself, as a chunk is (e82f6af7f, 7adc8cc79 in the gate). Such a case has no verdict when a line came that answers nothing, and a closing request without an answer says why (0737180e1, 83d27f877 in the gate). a23725fad9c9aea9e read and approved both.
- The wide run that approval asked for is the one of the entry above: drt-suite, cli-suite and `features` on the landed code.
- The stand-in oracles of the tests were looked through after the red row in `replay-target.test.ts`: no other one reads an argument before the name.
