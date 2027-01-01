---
id: T-P6-799
title: "The full check of main has a place of its own in the queue and never holds back a landing"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2027-01-01T02:00Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/heavy.mjs"
  - "scripts/check-steps/README.md"
  - "tests/memory-scope.test.ts"
  - "tests/support/own-queue.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/heavy-killed.test.ts"
  - "packages/cli/test/support/lean-replay.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/analyze-lean-replay-build.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-799 — The full check of main has a place of its own in the queue and never holds back a landing

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, on the order of the coordinator after the study of the cli suite.

## Goal

A landing waits for no full check, and the full check waits for no landing.

## Why

On 2027-01-01 the full check of main stood first in the queue from 01:54:55 and waited 1,968 s for one of two suites to end. All that time it held back the landing behind it: the front suite of place 1 waited 1,078 s and the spec-readers 1,224 s. In 36 hours 11 of 46 full checks waited longer than 900 s, and 24 runs of landings longer than 300 s.

## Plan

1. A full check has its own place beside the four of the suites. It starts when its memory is there, without a look at the processor.
2. It has a lower weight than a landing. The weight rises to the normal one when the last full check of main ended more than 60 minutes ago, or when this one has run for a stated time.
3. Copies of the scripts from before this task run beside the new ones in older worktrees. Both must agree on who has the place.
4. The README and PROTOCOL §14 say the new rule.

## Acceptance

- [x] No full check, live or waiting, holds a run of a landing back; a test for it that is red with the old rule
- [x] A full check starts beside four suites when the memory is there, and the memory is asked first; numbers from the kept logs show that the memory is enough
- [x] The weight is low only for a stated time, and normal when main's last answer is older than 60 minutes or not known
- [x] A holder that dies frees the place; an old and a new copy never both hold it, tested with the real old copy and a private queue
- [x] Ten rounds before and ten after: the time the front suite waits, and the time from the start of main's full check to its answer

## Handoff log

### 2027-01-01T03:40Z · a091-successor-2 (obj-O3) · claimed → review (code 6ff10e45a)
- **Did:** a full check waits with a ticket of its own, `own-…`, and has its own place, `slot-full-0`. The order of the suites counts suites only. It asks for its memory and the memory pressure, not for the processor, and waits 15 minutes at most unless another full check is live. Its weight is 50 and rises to 100 after 30 minutes, or when main's last answer is 60 minutes old or not known.
- **Its need of memory** is 26 GiB in the sum before the start (the most that 96 full checks took was 25.8), and the suites that run count on top. When it starts after its longest wait without that memory, the log says so in one line, `MEMORY SHORT`, with what was free.
- **Old and new copies side by side:** the real old copy (T-P6-797's worktree) and this one, in a private queue: 16 full checks at once, never two together. A killed holder of either version was replaced by the other. The reviewer repeated it with main's copy.
- **Altered versions, from the list that the coordinator allowed:** 11 faults in 12 versions, all found by a row. None was refused by the safety check and none is committed. Before each run the tests prove that their queue folder is a temporary one of their own (`tests/support/own-queue.ts`). The worktree had no difference afterwards, and the real queue had no entry of this worktree. Two of them end at the limit of the row, because the fault is a wait without end.
- **A row of `tests/heavy-killed.test.ts` was red now and then, without any fault in the queue:** the stand-in wrote its marker before its lines had left it, and was killed then. It writes the marker afterwards now.
- **Checks on 6ff10e45a:** all quick checks, 23 files that use the queue (1,247 passed) and the readers, exit 0.
- **Before, for the last point.** The wait of the whole front suite of a landing, the ten runs in the kept logs from 2026-12-31 23:16 to 2027-01-01 03:20: 54, 395, 58, 3, 1, 1, 1078, 19, 2 and 1,800 s; median 36, mean 341. Main's full check, ten that ended, from 2026-12-31 21:08 to 2027-01-01 01:23, start to end with the wait in brackets: 1,952 (1,024), 1,238 (597), 308 (0), 1,340 (0), 2,095 (1,412), 710 (0), 1,773 (1,064), 1,470 (1,028), 1,450 (0), 1,879 s (1,173). The one after them began at 01:54 and still ran at 04:38.
- **Open:** ten rounds after the merge, from the use on main.
- **Not run:** a whole gate; `pnpm check`.
- **For whoever merges it:** between two rounds, after both places have been told. Old and new copies may run side by side.
- **Next:** the review by ab8aa09ce4c03d8c2.

### 2027-01-01T03:40Z · obj-O7-rev-421 (reviewer) · review → done (code 6ff10e45a)
- **Read:** source, README, PROTOCOL and tests whole on 1d67bb17b, and the difference to d5227e535: one variable of the tests instead of a new one, with the same default, and the sentence on which commits `isAnswer` counts.
- **Run on 1d67bb17b:** main's old copy against the new one in a private queue: one holder at any time both ways, and the new full check passes an old one that waits for suites. Six test files (`heavy-guards`, `heavy-queue`, `heavy-killed`, `memory-scope`, `suite-record`, `test-reuse-commands`): 368 of 368. Nothing of it was in the real queue.
- **Not run again by me on 6ff10e45a:** `test-variables`, the row of `memory-scope` and the quick checks are the author's result.
- **Open:** the ten rounds after the merge. They can only be measured on main, so they do not hold `done` back; whoever measures them adds them here.

### 2027-01-01T06:31Z · a091-successor-2 (obj-O3) · measure 2 of the study, more weight for the suites of a landing, is dropped
One round, with weight 300 for the suites of the landing, 2027-01-01 06:17 to 06:46, beside the round of 05:25 without it:

| | Without | With weight 300 |
|---|---|---|
| cli suite | 1,719 s, 115 files, 8,005 s of processor time, load 92 | 1,748 s, 116 files, 8,365 s, load 101 |
| front suite | 1,242 s | about 1,260 s, without the repeat of five red files |
| `main`'s full check | 439 s (04cdd845d), 2,003 s of processor time, load 57 | 728 s (da15da2e9), 1,984 s, load 94 |

The suites were not faster, and the full check beside them ran 66 % longer, a part of it from the higher load. One round shows no small effect. By decision of the coordinator the weight stays off.

### 2027-01-01T10:18Z · a091-successor-2 · note, reuse of equal Lean starts: measured and dropped
- **Decision (coordinator, 2027-01-01):** not built. It would save at most about 260 s of processor time in an average round, which does not pay for a second way to believe in old results.
- **Measured:** 39 of 116 cli test files at 78b500291 and at a8226f3f7, 148 commits apart, each start of Lean with the content of all its inputs. Six files that need the real Lean are out (lean-wall, walled-build-twice, walled-build-without, build-beside, lean-toolchain, helper-ends).

| Starts of Lean in the other 33 files, second commit | Lean, s of processor time |
|---|---|
| all | 874 |
| no equal start at the first commit | 98 |
| equal start, another result: the report carries a random key for each call | 369 |
| equal start, other `.olean` and `.trace` files (4 starts, cause not searched) | 47 |
| equal start, equal result | 359 |

- **The random key stays.** It proves that Lean ran now and that nobody wrote the report, so those 369 s cannot be reused.
- **In a round:** 359 s are 830 to 1,100 s in a round that runs all cli tests. An average round of 2026-12-31 ran about 2,580 s of tests of all kinds, and all cli tests are 10,764 s: a quarter at most.
- **Within one test file** there are almost no equal starts (3 s). Reuse between test files that run at once (form A) was dropped before.

### 2027-01-01T10:19Z · a091-successor-2 · note, Node's compile cache for the cli tests: measured, below the bar
- **Bar (coordinator, 2027-01-01):** built only if it saves about 300 s of processor time in an average round, and no result can depend on what lies in the cache.
- **Measured per start, processor time without and with a filled cache:** `extract` 1.59 and 0.86 s, `translate` 0.94 and 0.49 s, the Node part of `verify` 3.05 and 2.15 s. The first start of each test file costs 0.12 to 0.16 s more, since the cache lies in the folder of that file.
- **In a round:** 115 to 240 s of the 7,200 s of a round that runs all cli tests, so at most 3.3 %. An average round of 2026-12-31 ran about 2,580 s of tests, a quarter of all cli tests (10,764 s): at most about 60 s.
- **Not measured:** the starts of our scripts in the tests of the other suites. For 300 s they would have to save about a sixth of all processor time of an average round.
- **So it is not built.** Whether the record of what a test read stays the same with a cache was not tried.

### 2027-01-01T11:04Z · a091-successor-2 · note, the task stays done: a repair for tests that waited for a build of their gate
- **What happened:** in place 1's gate for T-P6-805 three rows of `analyze-lean-replay-build.test.ts` were ended at 100 s. They waited for the gate's own `lake build TsLean.Tests`. No expectation had failed.
- **Cause:** the rows put a script in the place of `lake`. Asked with `--no-build` what is missing, it named nothing, so the command line had to wait for the lock of the repository. The real lake names only modules of the generated workspace, and its build takes no lock of the repository.
- **Repair (branch tsl/T-P6-799-lake, ff743ea52):** the script answers with the text of Lean 4.34.0; the comment says how to get that text again. In `analyze-lean-replay.test.ts` the analysis of the whole corpus runs before the rows, as `sharedLean` does: its oracle is built in the repository itself, so it has to wait there, and did in a red run of 2026-12-31.
- **Rows:** two new ones on a repository of their own whose lock the row holds. With the answer of lake the build does not wait. With an answer that names nothing it waits, which its own message proves, and goes on when the lock is free. With the old answer the first is red.
- **Proof:** both files with the lock of the worktree held for 200 s by another process: 32 tests green. No limit is raised and no row dropped.
- Evidence: ff743ea52

### 2027-01-01T11:38Z · obj-landing-1 · note, the task stays done: the repair lands as 5dd13aeb7
- **What lands:** 5dd13aeb7, not ff743ea52 of the note above, which failed the type check in the short hold of T-P6-805 and left that round.
- **Yes:** a868d9042a7000864, for the same patch on main, 20a3f1a99. He read it and ran both type steps.
- **Gate of landing place 1 on 20a3f1a99:** 11 checks green; cli 12 files run and 116 reused, 3,128 tests. `helper-ends.test.ts`, which this repair does not change, was red alone once and green in the repeat.
- **Stays open, by decision:** the row "run from a subdirectory of the repository" can still wait for a build that is writing in the repository, and be ended at 100 s.

### 2027-01-01T13:35Z · a091-successor-2 · the count after ten checks of main: no check waited for a place any more
- **Wait of main's full check for a place:** before, 6 of 10 waited, 597 to 1,412 s, 6,298 s together. After, none of ten.
- **Its wait for memory** is a reason of its own, and it is new: 4 of 10 waited, 22, 146, 300 and 728 s, 1,196 s together. The longest wait for memory is 15 minutes; none came to it.
- **From the order of the check to its answer, the wait included:** before, 308 to 2,095 s, median 1,460 s. After, the eight checks that reuse: 285 to 1,029 s, median 500 s.
- **The other two after the change are complete checks without reuse** (the net was late): 69c3d4596 took from 09:06 to 12:23 and was red, f2cd8b3ae took 7,218 s and was green. No check before the change was complete, so they are not compared.
- **Wait of the front suite of a landing:** before, 10 rounds, median 36 s, 3,411 s together, the longest 1,800 s. After, 16 rounds, median 2 s, 907 s together, the longest 355 s.
- **What these numbers do not say:** the load of the two times was not the same, and the tests that a check had to run were not. The places are the part that the change explains; the shorter length is so only partly.
