---
id: T-P6-858
title: "The tests of many programs against Node share their files"
phase: P6
lane: process
status: done
owner: obj-O1
claimed_at: 2027-01-01T19:30Z
size: M
priority: critical-path
depends_on: [T-P6-851]
human_gate: null
touches:
  - "packages/front/test/another-program.test.ts"
  - "packages/front/test/support/many-programs.ts"
  - "packages/front/test/syntax-against-node.test.ts"
  - "packages/front/test/unlinked-names.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-858 — The tests of many programs against Node share their files

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by obj-O1, by order of the coordinator.

## Goal

`syntax-against-node.test.ts` and `unlinked-names.test.ts` ask about the same programs and write far fewer files.

## Why

Both pass their time limits only without the recorder, or only at a low load. In the gate of place 1 on 7f6bcc7f3 one row of syntax-against-node.test.ts took 237 s of its 120 s, and the file 784 s. unlinked-names.test.ts took 274 s without the recorder and more than 660 s with it. The row of 237 s has 7,000 programs and takes about 10 s without the recorder at a load of 95: it waits for the calls on its files, not for a process.

## Plan

1. One helper for the files of many programs (`support/many-programs.ts`), over `WrittenFiles` of T-P6-851.
2. unlinked-names.test.ts: groups with the same file share it, and an option changes no file (plan of ae7abec53ee039d37).
3. syntax-against-node.test.ts: the files stay from row to row, and the row of 7,000 programs becomes one row per form, each with its exact number.
4. No program and no group goes, and no limit is raised.
5. What the list of the ten files with the most writes puts above these two.

## Acceptance

- [x] The same programs and groups, with the same answers, compared one by one with the old form
- [x] The calls at which the recorder stops: not counted, by decision of the coordinator
- [x] The clock before and after, from two rounds of landing place 1 under the recorder. By decision of the coordinator this takes the place of three pairs at a load under 40, with processor seconds too
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T20:35Z · obj-O1 · implementation handoff
- **Head:** 2b0678049, branch tsl/T-P6-858, two commits on T-P6-851 (4d2a9231f). Four test files, nothing of the product.
- **What it does:** syntax-against-node.test.ts keeps its files from row to row, and Node gets the programs by stdin; the row of 7,000 programs is ten rows, one for each form of an assertion. unlinked-names.test.ts has one project for all groups, and groups with the same file share it.
- **Same answers:** 31,791 programs and 53,674 groups, compared one by one with the old form.
- **Shown red:** an error of a shared file that counts for its first group only; a CommonJS file that Node cannot parse and that two groups share; a group that names a file which is not there.
- **Clock, without the recorder, one run each at a load between 60 and 110:** unlinked-names 243 s before, 66 to 112 s after. **syntax-against-node gains nothing:** 63 s before, 72 s after. For that file the gain is the time limit of each row.
- **Checks on 2b0678049:** the nine quick checks and the four test files (193 rows) are green.
- **Open:** the calls under the recorder, three pairs at a load under 40, and the list of the ten files with the most writes. They wait for a quiet machine, and come into this log.
- **Review:** a92d7a85af4dcdf1b gave its yes for d87880d93. 2b0678049 adds one type annotation, found by the type check.

### 2027-01-01T21:24Z · a091-successor-2 (obj-O3) (reviewer) · review → done (75af3ce89)
- **Read:** both commits, as d87880d93 and 2b0678049. They are 4186b8e7f and 75af3ce89 in the landing, unchanged by `git range-diff`.
- **Run by me:** whether Node's answer for a group depends on the groups before it, where the files beside it are shared. 120 groups in one process forwards, backwards, and each in a process of its own: the same answers. The comparison with the old form, 31,791 programs and 53,674 groups, is the author's.
- **Gate of landing place 1 on 75af3ce89** (tree 65303cf82), 2027-01-01, 21:47:18 to 22:23:43 local time: green. I read the result files: 20 checks, all green on this commit and tree. The log of the front suite says 416 files, 24,259 tests passed.
- **Time of the slow files in that gate, under the recorder and at a high load,** against the last round of the place: syntax-against-node 241 s (784 s); unlinked-names 628 s, not measured to its end before. Two rounds at different loads are no measurement.
- **Still open, and no reason against `done`:** the calls at which the recorder stops, and the three pairs at a load under 40. The author adds them to this log.
- **Not run by me:** the gate itself, the whole suites, types and lint. **Not run for this landing:** the cli suite, by the gate's own rule, and `pnpm check`; the sentinel runs them after the merge (§9.2).

### 2027-01-01T21:28Z · obj-O1 · the boxes of the measurements
- **By order of the coordinator** the count of the calls and the measuring runs at a low load are off: they would cost more than they tell.
- **The numbers of place 1 take their place**, in clock seconds under the recorder, last round before and round of 75af3ce89: syntax-against-node 784 → 241. unlinked-names takes 628 and was not measured to its end before. The loads of the two rounds were not the same, so this shows the size of the gain and no exact factor.
- **syntax-against-node** gained nothing in my single runs without the recorder (63 s and 72 s). Its gain is under the recorder.
- **unlinked-names is the slowest file now.** T-P6-855 makes its run under the recorder cheaper.
