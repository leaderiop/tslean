---
id: T-P6-702
title: "The tests keep the answer of a judge run under everything it reads, and the full check of main compares each kept answer with a fresh one"
phase: P6
lane: process
status: dropped
owner: obj-O3
claimed_at: 2026-12-30T17:00Z
size: M
priority: normal
depends_on: [T-P6-688, T-P6-701]
human_gate: null
touches:
  - "packages/cli/test/support/**"
  - "packages/cli/test/proven-needs-every-step.test.ts"
  - "packages/cli/test/verdict.test.ts"
  - "packages/cli/test/kept-judge.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-702 — The same question to the judge is asked once

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order. The conditions below are the coordinator's.

## Goal
A landing does not wait for a judge run whose question, byte for byte, was answered before; and no answer is believed for good that a fresh run would not give.

## Why
Counted on 2026-12-30 for `proven-needs-every-step`, `verify-shipped-build` and `verdict`: how many of the 96 judge runs have the same input as in the head before.

| Pair of heads | Same input | CPU of these runs | CPU of the three files |
|---|---|---|---|
| 3ef05d720, cb5950b7d: no source of the product changed | 96 | 726 s | 990 s |
| 1f6f4dc06, dbef2d3c6: 28 source files, most in `packages/front` | 90 | 712 s | 1,101 s |

- Each run with the same input gave the same report, apart from the time that it states for the replay.
- In every run these differ and mean nothing: folder names, the random key of the report, the order of the wall's mounts. A run without a wall also inherits the whole environment of the test, with run marks and session values.
- Lean does not always write the same file twice: two modules of `TsLeanCorpus` had about 50 other bytes with the same source. With the hash of the whole library folder, 0 of the 41 runs of the first two files were the same in the second pair. With the loaded modules only, 35 were; the 6 others load that corpus.
- Limits of the count: one pair with a changed front end, three files, a loaded machine, heads without T-P6-688. In the first pair the compiled library had been copied, so its sameness proves nothing. The loaded modules were taken from the names in the program text.

## Conditions
1. **Count again first,** with T-P6-688 on main and a second pair that changes `packages/front`. Below 400 s of processor time saved for one landing, this task is dropped.
2. Only in the tests of this repository: the code is in the support of the tests, not in the path of the product. No variable and no file lets a user's `ts-lean` use a kept answer.
3. The full check of main and the nightly always run the judge, and compare each answer with the kept one. A difference is red, and no new record.
4. The key holds the program text, the compiled judge, the arguments, the environment that Lean can use, the rules of the wall, the toolchain and the compiled modules that the run loads. The loaded modules are read from the compiled files, never from names in the text. What cannot be read means: run it.
5. Only an answer, accepted or refused, of a judge that ended by itself is kept; no time limit, no kill, no failed build.
6. A row that also judges the wall runs it. All 39 runs that go through the wall count as such until each one is named as not doing so.

## Acceptance criteria
- [x] The second count is in the log, with the decision to build or to drop
- [ ] A row for each part of the key: another value of it is another question
- [ ] A row for each thing that is not kept: time limit, kill, failed build, a module that cannot be read
- [ ] A row: a kept answer that differs from the fresh one makes the full check red, and stays as it is
- [ ] A row: `ts-lean` as a user starts it takes no kept answer, whatever the environment says
- [ ] The processor time of the three files before and after, of one landing

## Handoff log

**2026-12-30, a091-successor-2: the second count. The task stays.** Heads 726c20d4a (with T-P6-688) and 39f576652 (tsl/X-1, with T-P6-701): 117 source files differ, 95 of them in `packages/front`, 4 in `packages/cli/src/lean`.

| File | Judge runs in the second head | Asked before, byte for byte | CPU of these runs |
|---|---|---|---|
| proven-needs-every-step | 18 | 18 | 225 s |
| verify-shipped-build | 14 | 14 | 163 s |
| verdict | 67 | 67 | 296 s |
| Sum | 99 | 99 | 684 s |

- All 99 reports were the same, apart from the time that each states for its replay. The limit was 400 s.
- Here the key had the whole folder of the compiled library, less the parts that a run cannot load, so it was stricter than the loaded modules.
- **Limit:** the compiled files of both worktrees come from one copy, and Lake built only what had changed. That Lean can write other bytes for the same source was therefore not tried again; see the first count.
- **What it means for a landing:** 684 s is the most for these three files, and only when all three have to run. A file whose record is reused costs nothing today either.
- Not looked at: which of the runs through the wall also judge the wall (condition 6). Those stay real, so the saving will be smaller than 684 s; how much smaller is the first thing to find out, and the limit of 400 s holds for that number too.

**2026-12-30, a091-successor-2: which runs also judge the wall (condition 6). The task stays: 85 of the 99 runs, 521 s, can use a kept answer.**
- `verdict`, 67 runs, 296 s: none goes through the wall.
- `proven-needs-every-step`, 18 runs, 225 s: all go through the wall. Its rows are about what `verify` says of a theorem when a step has failed; no row says anything of the wall. All ended with an answer.
- `verify-shipped-build`, 14 runs, 163 s: these stay real. Its rows are about compiled files from elsewhere that are not used, and for that the wall is one of the means.
- This is by the titles and the code of the rows. No row was run without its wall to see whether it notices.

**2026-12-30, a091-successor-2: how it is built.** The answers go into the store of `lean()` (T-P6-114), with a key of their own. That folder is already no input of a test, the full check that reuses nothing already asks again there, and a wrong answer there already turns the store off. So no script changes and no record ends. The modules that a run loaded are those that Lean names in the report of the audit; the import lists in the compiled files must say the same, or nothing is kept.

**2026-12-30, a091-successor-2: claimed → dropped, by the coordinator's decision. It saves about 368 s of processor time for one landing; the limit was 400 s, set before the measurement.**
- **Measured:** `verdict` and `proven-needs-every-step` together, two pairs in turn, at a load of about 90 to 100. Without kept answers 669 s and 668 s, with them 285 s and 316 s: 384 s and 352 s less. All 88 rows were green in each of the four runs. The chance of one in ten that an answer is asked again is in these numbers.
- **Single runs differ much:** earlier ones took 727 s (the first fill) and 617 s without kept answers, 331 s and 292 s with them.
- **Only when** both files have to run and the answers are already kept. `verify-shipped-build` stays real (condition 6), so it saves nothing.
- **Why less than the 521 s of the count:** not looked at in parts.
- **Against it:** 617 lines more in the test support, and a kept answer of the judge.
- **The branches stay:** `tsl/T-P6-702` (8fa779e55, on 39f576652) and the same moved, `tsl/T-P6-702-land` (8c8c4b4fd, on abc366207). Not reviewed; the checks of PROTOCOL §7 were not run on them.
