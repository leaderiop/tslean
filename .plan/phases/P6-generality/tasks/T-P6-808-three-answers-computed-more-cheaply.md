---
id: T-P6-808
title: "Three places compute the same answer with much less processor time"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2027-01-01T05:50Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "lean/TsLeanJudge.lean"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/judge-built.ts"
  - "packages/cli/src/lean/built.ts"
  - "packages/cli/test/theorems-of-the-proofs.test.ts"
  - "packages/cli/test/lake-hash.test.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/src/node-util.d.ts"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/test/fixtures/lean/**"
  - "packages/tsir/test/is-date.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-808 — Three places compute the same answer with much less processor time

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, on the order of the coordinator.

## Goal

The cli suite takes 500 to 650 s less processor time, and no answer of ours changes.

## Why

The cli suite took 8,005 s of processor time in the green round of 2027-01-01 05:25. Three places take more of it than their answer needs:

- **The introspection** looks for the theorems of the proof library among all constants, 143,281 in a project of one line. It asks each for its module: 2.4 s in each start, and 94 to 149 starts in the suite.
- **`lakeHash`**, which compares compiled files with what their build made, computes 64-bit products with BigInt: 2.9 s for an oracle program.
- **`isDate`** throws and catches an error for every object that is no date.

## Plan

Three commits, so that each can be taken back alone.

1. The introspection asks for the module of a constant only when it is a theorem, and looks at the name of each module once. Which module a constant is from is what Lean holds (`getModuleIdxFor?`), not a name and not what a file claims. If that is not certain, this part is left out.
2. `lakeHash` computes with two halves of 32 bits. The old form stays in the tests as the oracle.
3. `isDate` asks for the slot without an error.

## Acceptance

- [x] Introspection: the same theorems as before for a library that declares a constant of Lean again, for one that hides a theorem or an axiom under a name of Lean or in a module named like one of Lean's, and for a `sorry` outside the proof library
- [x] `lakeHash`: equal to the old form on random bytes of every length around the block limits, on empty and large files and on all compiled files at hand
- [x] `isDate`: equal to the old form also for a changed prototype, a Proxy and a Date of another realm
- [x] Processor time before and after, measured in the same way
- [x] No recorded answer of Lean changes; of the 10 recorded scenarios only the hash of our program's text does

## Handoff log

### 2027-01-01T05:50Z · a091-successor-2 (obj-O3) · claimed → review
Three commits, each can be taken back alone.

| Commit | The test that holds the old form beside the new one | Inputs |
|---|---|---|
| 45fca4273 introspection | `theorems-of-the-proofs.test.ts`: Lean runs both loops in one environment | 9 libraries: a constant of Lean declared again, the same in a module that imports it, a theorem and an axiom hidden under a name of Lean, a module named like one of Lean's, a library beside ours with a similar name, parts, `Init`, a library that is not there |
| 678cf2e62 `lakeHash` | `lake-hash.test.ts` | 40 random inputs of each length from 0 to 72, edge values at each place, parts of a larger buffer, 65,535 to 65,537 bytes, 3,000,001 bytes, every compiled file of our library |
| 7f31a72de `isDate` | `is-date.test.ts` | 24 values, with a changed prototype, a Proxy and a Date of another realm |

- **What a wrong answer would let through.** Introspection: a theorem of the proof library is missing from the report, or one of Lean or of another library counts as its own. Hash: a changed compiled file passes for the built one, or a built one is called changed.
- **Introspection, why it is the same:** the condition is the old one in another order. The module comes from `getModuleIdxFor?` as before, never from a name. I left the plan's loop over the names a module declares: Lean's table also holds names that exist only as compiled code.
- **Processor time**, each in turns with the old code on the same busy machine:

| | Before | After |
|---|---|---|
| search for the theorems, in Lean | 1.1 to 1.3 s (2.4 s under high load) | 0.19 s |
| comparing an oracle program with its build | 2.7 to 2.9 s | 0.9 to 1.0 s |
| `isDate` for 200,000 objects | 443 ms | 4 ms |
| a whole `verify` of a project of one line, three runs each | 17.3, 17.6, 17.7 s | 14.9, 15.1, 18.1 s |

- **The 500 to 650 s of the goal are not shown.** I estimated them from times under high load. The saving of a whole suite is read from the first gate.
- **Wrong versions, each caught by its rows:** 3 of the introspection (the inner names of Lean kept out no more, the module compared by equality, the theorem chosen by its name), 4 of the hash, 2 of `isDate`. They are not in the branch.
- **Recordings:** 23 `sha256` in 10 files of scenarios, all of our program's text.
- **Checks:** the quick checks and types, exit 0 but for the step that says it was a partial run; step 81; 84 test files of tsir, of the Lean programs and of the scenarios: 83 green, one red because `lake-hash.test.ts` was not on the list of `vitest.config.ts`. It is now, and that file and `vitest-projects.test.ts` are green (18). The 84 did not run again after that line.
- **Not run:** a whole gate; `pnpm check`.
- **Next:** the review by a4acaf9379d5cf3d7, who did not write it.

### 2027-01-01T08:05Z · obj-O1 (reviewer) · review → done (5dedf8ed8)
- **Read:** the three commits, the handoff and 5dedf8ed8 (read as 1bef364da, the same patch before the rebase; `git range-diff` shows all five commits of this task equal). No finding is left.
- **Own checks:** the new hash equals the old form on 300,000 random inputs of mine, and the hash in the trace of Lake for 266 of 266 compiled files. The 38 tests of its three new test files are green, run before 5dedf8ed8; I did not run the hash's test again after it. In the recordings only `sha256` changes.
- **The goal of 500 to 650 s is NOT shown.** What was measured of whole rounds of the cli suite:

| Round (local time) | Files run | Duration | Processor time |
|---|---|---|---|
| 05:25, without this task | 115 | 1,719 s | 8,005 s |
| 06:13, without | 116 | 1,748 s | 8,365 s |
| 07:51, with (1bef364da) | 124 | 2,021 s | 8,069 s |
| 07:07, without | 64 | 1,357 s | 5,705 s |
| 08:35, with (c6daa4595) | 64 | 1,464 s | 5,631 s |

  The total with this task is not clearly below both earlier totals: more than that of 05:25, less than that of 06:13, over more files. The two rounds of 64 files differ by 74 s, 1 %. The load differed in all of them. On the files that ran in both, the sum of their running times fell by 7 % (06:13) and 5 % (05:25) in the first round with it, and rose from 7,241 to 8,239 s in the second, under a higher load.
- **One file alone on both heads, by me:** `report-size.test.ts`, user and system time together, 1bef364da against 3b69ee33a. With: 191, 202 s. Without: 209, 210, 217 s. About 7 % less, in few runs at loads from 81 to 162. The fourth planned run and the second file (`proven-needs-extraction.test.ts`) were not finished when this was written.
- **What is shown** is the author's measurement of each place alone: the search for the theorems 1.1 to 1.3 s to 0.19 s, the comparison of an oracle program 2.7 to 2.9 s to 0.9 to 1.0 s, `isDate` 443 to 4 ms for 200,000 objects. The answers are the same and the cost of each is lower, so the task is done without its number.
- **Suites: run by landing place 1, not by me.** First hold, 1bef364da: cli 124 files, translate and drt (51 files) green; front had one red file, `lower-panic-fixtures`, from T-P6-807 and repaired there. Second hold, c6daa4595 (T-P6-807 and this task on 2a63bd4cd), 08:35:47 to 09:00:44 local time: every check green; cli 64 files run and 63 taken over, front 371 and 29, translate 27 and 433, drt 2 and 49.
- **Not run:** `pnpm check` (the sentinel, §9.2), mutation tests, and the files that the gate leaves to the check of main.

### 2027-01-01T08:28Z · a091-successor-2 (obj-O3) · three files before and after, in pairs (done stays done)
Processor time of a whole `vitest run` of one file, without the recorder: 8f4de25fc (before) and aec340dde (after), in turn, load about 100, every run green.

| File | Before | After | Change |
|---|---|---|---|
| `library-takes-no-part` | 227.7, 232.4 s | 233.7, 186.5 s | +3 %, -20 % |
| `lean-compiled-files` | 207.2, 213.9 s | 191.5, 218.2 s | -8 %, +2 % |
| `proven-needs-extraction` | 145.5, 154.5 s | 133.0, 134.1 s | -9 %, -13 % |
| All six pairs | 1,181 s | 1,097 s | -7 % |

The spread of the pairs is larger than the mean. The goal of 500 to 650 s for the suite stays not shown. By decision of the coordinator nothing more is measured for it.
