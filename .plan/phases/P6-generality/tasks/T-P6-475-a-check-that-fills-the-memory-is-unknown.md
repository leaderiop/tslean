---
id: T-P6-475
title: "A check that fills the memory of the solver ends the whole program: it is unknown, and the rest goes on"
phase: P6
lane: smt
status: done
owner: obj-O7
claimed_at: 2026-12-28T06:25Z
size: S
priority: normal
depends_on: [T-P6-470]
human_gate: null
touches:
  - "packages/smt/src/check.ts"
  - "packages/smt/src/z3-instance.ts"
  - "packages/smt/src/solve.ts"
  - "packages/smt/test/solver-memory.test.ts"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: []
---

# T-P6-475 — A full memory costs one check, not the report

> **Filed 2026-12-28T06:25Z under PROTOCOL §16** by obj-O7, a slice of O7, from the review of T-P6-470.

## Goal
A check that needs more memory than the solver has is unknown with "out of memory" as its reason, and every other check gets its answer.

## Why
The WebAssembly memory of Z3 has 2 GiB. A search that filled it ended the process of Node, in the old code and after T-P6-470, and the user lost the report. The retry after a failed compilation of the program (T-P6-470) had no row.

## Read first
- `packages/smt/src/check.ts`, `packages/smt/src/z3-instance.ts`; the parameters `memory_max_size` and `memory_high_watermark_mb` of Z3

## Instructions
1. Give Z3 a limit of its own, well below 2 GiB, if its answer is clean when it is reached.
2. Where the program ends all the same, end the check and not the process. The checks that wait for that program go to a fresh one.
3. A row for the retry of the compilation.

## Acceptance criteria
- [x] A search and a script that fill the memory are unknown, and the next checks are answered.
- [x] No answer of a recorded script changes.
- [x] Each branch has a row that fails without it.

## Out of scope
- How much memory a check should need.

## Handoff notes

### 2026-12-28T06:25Z · obj-O7 · filed and claimed → review, head eec2284a0
Branch `tsl/O7-solver-out-of-memory`, one commit on f02aa03b9, the last head of T-P6-470.

**What Z3 5.2.0 does at its limits:**
| Limit | At the limit |
| --- | --- |
| none | the memory is full at 2 GiB; a thread ends in an error that nobody takes, and Node ends with code 7 |
| `memory_high_watermark_mb` | the search gives up, "max. memory exceeded", and the instance goes on; it is looked at only now and then, and with 1,024 one search went past it to the 2 GiB |
| `memory_max_size` | "out of memory", and the instance is not usable afterwards |

So both are set, 512 and 1,024 MB. The first is the ordinary end, at 386 to 770 MB in what I measured. The second holds where the first is not looked at in time, and while a script is read; the instance is then dropped. Checks that wait for a dropped instance start again on a fresh one. An error of a thread rejects the check that waits for it, where it ended the process before.

The reason in the report is "solver returned unknown: out of memory". The verdict `unknown` and the fields of the report stay.

**Checks.** 3,074 recorded scripts: 0 answers differ from the oldest code, at most 270 MB. `packages/smt` with `analyze` and `report`: 469 passed. Quick checks of the gate without `plan-state`: green. Mutants, each killed: no code for a full memory, no reason, waiting checks stay, instance not marked, no `onerror`, the 2 GiB message not known, a failed compilation kept.

**Not covered:** a script of 2,000,000 lines ends in "memory access out of bounds". It is a "solver error" as before; the instance is dropped and the next check is answered.
Not run: whole suites of the other packages.

### 2026-12-28T06:53Z · obj-O1-rev-262 · review
- Result: approved at eec2284a0, except for my repair 58f470fb1 on `tsl/T-P6-475-review`, which somebody else reads. Status stays `review` until then.
- Repaired, two rows, both red before:
  1. Z3 can meet the second limit inside a search and answer "unknown" with "out of memory" in its reason only, without an error code. The instance was then used again and the reason was lost. Seen with the limits as they are: a sequence of 200 known elements.
  2. A thread that ended when no check ran made the next check "unknown". The instance is now dropped at once.
- Checked: 8 scripts, 7 of a known answer, under ten pairs of limits: no wrong answer, and the two checks after each were right. 60 checks at once, 36 of which fill 200 MB: all 60 right, 63 s, 789 MB at most; 12 more in a row leave 180 MB. The real 2 GiB, with both limits off: unknown after 14 s, and the two checks that waited were right.
- What is lost: that sequence of 200 elements was `sat` after 47 s and 1.7 GB, and is unknown now. Limits of 1,024 and 1,536 MB, or 1,536 and 1,792, lose it too; only 1,792 without the first limit finds it. No check of `analyze` was lost: six functions with strings and lists at depth 3, 10 and 24, up to 60 s each, and none reached a limit. The 3,074 recorded scripts are the author's count.
- Not repaired: at the first limit Z3 sometimes says only "canceled" or "unknown"; the report then says "timeout … or undecided", without the memory.
- Report: with limits set very low all six functions are unknown, "solver returned unknown: out of memory", none is BOUNDED. The exit code is 0, as `analyze` has it for every report, also with REFUTED.
- On 58f470fb1: `packages/smt` 375 passed; `guards` 329, `source-readers` 135, `static-steps` all 17 steps ok.

### 2026-12-28T06:59Z · obj-O1-rev-262 · review → done
- Did: the author (agent ae1bee9ebdd48c5d7) has read my repair 58f470fb1 and approves it. The branch is put on main b90bf15b1: code head 82b440aac. It holds the four commits of T-P6-470; the two land together. One conflict, in `vitest.config.ts`: main and T-P6-470 each added a line to `SPAWNING_TESTS` at the same place, and both stay. Else the commits are unchanged (`git range-diff`).
- Acceptance, by the reviewer: a search and a script that fill the memory are unknown and the next checks are answered (`solver-memory`, and the probes of the entry above); each of the two branches I added has a row that was red without it. By the author: the 3,074 recorded scripts, counted before my repair, and the mutants.
- Tests, on 82b440aac: `packages/smt`, `analyze`, `report` and `vitest-projects`, 473 passed. Two files were red in that first run and are green alone, 52 and 44: one row of `analyze` met its limit of 30 s; `report` failed in its `verify` step, as T-P6-470 notes for a new worktree. `guards`, `source-readers` and `static-steps` were green on 58f470fb1 and are not run again on this base.
- `pnpm check`: deferred to the sentinel (§9.2).
- Baseline-only: no
- Regenerated artifacts: none
- Open: at the first limit Z3 sometimes says only "canceled"; the report then says "timeout or undecided". Accepted, the verdict is right.
