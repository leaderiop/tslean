---
id: T-P6-580
title: "A test file whose noted extractions all give the same is skipped after a change of the front end, if the shadow mode shows no miss and it saves enough"
phase: P6
lane: process
status: dropped
owner: obj-O3
claimed_at: 2026-12-30T20:04Z
size: M
priority: normal
depends_on: [T-P6-520, T-P6-634]
human_gate: null
touches:
  - "scripts/lib/front-doors.mjs"
  - "scripts/lib/noted-extractions.mjs"
  - "scripts/lib/shadow-extractions.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/test-record.mjs"
  - "tests/noted-extractions.test.ts"
  - "tests/shadow-extractions.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-580 — The skipping, after the shadow mode

> **Filed 2026-12-29 under PROTOCOL §16** (O3) by obj-O3-rev-409, on the coordinator's order: the second half of T-P6-520, which ends with the shadow mode landed. Reviewer: obj-O3-375.

## Goal
It is known from real changes whether the noted extractions may stand for a test file, and what that saves. Only if both answers are good, such a file is skipped.

## The stop
**One miss ends the task. There is no repair, no second start of the 50, and no change to the strict rule** (the coordinator, 2026-12-29, at 0 runs).
- A miss is a file that would have been skipped and that is red, or green with other counts than its record.
- A red one is run again alone, twice, by the check itself, on the same tree. Red in either run, or other counts: a miss. Green in both: no miss. The row stays in the log as "red under load" with its output, and the decision says how many there were.
- A red file whose run does not say what its programs give is treated the same: a miss until the two runs say otherwise.
- A check that is broken off writes down what it has seen. When it had no time for the two runs, the miss stands.
- No line of the log is ever deleted.
- **The collection begins when T-P6-634 is on `main`.** Only from then on does a check give each red file the two runs. Rows of a check that began before, and of a later check on a branch without T-P6-634, are kept and shown, and decide nothing.

## Instructions
1. **Collect.** `node scripts/test-record.mjs extractions` reports what the checks and gates have written down. The share is computed once, at the first call at or after 50 different changes of the front end and 24 hours, over the lines up to that point. It is stored and never computed again. Nothing about savings is printed before.
2. **Planted mistakes.** 50 changes in which there was nothing to miss prove little. Take about 20 mistakes in the front end that a test outside `packages/front` does catch. For each: the rule would have let that test run. State which test catches it.
3. **The saving, before anything is built.** From the same rows: the processor seconds of the files that would have been skipped, less those of the extractions that the look-up makes. **Under 5 % of the test time of a merged change the skipping is not built,** and this task ends with its numbers.
4. **Only then the look-up,** as designed in T-P6-520: each noted program is extracted once with the front end as it is, for all files that ask for it, and the answers are kept by the name of the program and the key of the front end's sources. A record that counted this way is not written again.
5. **The control:** the noted programs asked again with the sources unchanged give the same hashes, also a request that one run makes twice.

## Acceptance criteria
- [ ] The report: 50 changes and a day of landings, the files that would have been skipped, how each of them ended, by both rules
- [ ] About 20 planted mistakes, each with the test that catches it, and the rule lets that test run each time
- [ ] The saving in processor seconds over the 50 changes, stated before the look-up is built; under 5 % the task ends here
- [ ] If it is built: a row that a noted program which is refused now, or cannot be extracted, makes the file run; and one for a changed answer
- [ ] If it is built: processor seconds and wall time of a full check after the same small change of the front end, before and after, the extractions included
- [ ] The daily check without any reuse is as it was

## Out of scope
- The front end's own tests: see T-P6-519 for the numbers

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T15:36Z · obj-O2 (landing place 1) · claimed → todo: what decides, written before the first number
The shadow mode came with T-P6-520 and runs in every check and gate since 1cb0dcd50. At this moment `extractions` says 0 runs, so nothing below was chosen after a number. Nothing is skipped.
1. **A single miss ends the task** (the coordinator, 2026-12-29). This is stricter than *The stop* above: no repair and no second start of the 50, and no change to the strict rule. A red file that does not say what its programs give is asked again by hand; a miss there counts as one.
2. **When it is judged:** at 50 changes of the front end for which at least one file would have been skipped, and 24 hours between the first check and the last. The share is looked at once, then. The command prints none before.
3. **The number that decides:** `net / test`, at least **5 %**. `test` is the time of all test files that ran for the changes, also of a change after which no file could be skipped. `net` is the time of the files that would have been skipped, less twice the time of the look-up (each program once for a change; twice, because the checker is a process beside it), less 0.7 % of the time of every check, which is what the notes cost. So the saving has to pay for its own code each day.
4. **Under 5 %, or after a miss,** the skipping is not built, and the notes, the shadow mode and their door go too, by a task of their own: code that saves nothing is not kept.
5. **At 5 % or more** the 20 planted mistakes (instruction 2) come before the look-up is built. They can still end it.
The numbers are constants in `scripts/lib/shadow-extractions.mjs` (`DECISION`), and a row holds them.

**What was missing and is added.** The rows of T-P6-520 name only the files that qualify. A change after which none does left nothing, and the time of the other files was nowhere, so a share from them would have been too good. With T-P6-634 each check writes one line more, `extraction-checks.jsonl`: every file with its time alone, 0 when reused, nothing known when it went to vitest. Rows name their programs with their times, so one program is counted once for a change.

**Limits.** The times are elapsed seconds of runs alone, not processor seconds as the instructions ask: only elapsed ones are on record. Both sides of the share are taken the same way. A file in vitest counts with the mean of the others. All checks count, also those of an agent in its own worktree, not only gates.
**The key of the test records is as it was,** so no kept result ends by this change.
**Why `todo`:** the rest waits for the 50 changes, and no branch lands with a task that is not `done`. The recording is T-P6-634; until it is on main the rows of T-P6-520 count for misses only.

### 2026-12-29T15:52Z · obj-O2 · note, *The stop* and instruction 1 say what holds; still 0 runs on record
From the review of T-P6-634 by a868d9042a7000864 and the coordinator's decision. Where the entry above differs, this one and the section hold:
- A red file is asked by the check itself with two runs alone, not by hand. A load flake does not end the task, and is counted and printed.
- The share is computed once and stored. The entry above said "once", but the code of 3eee5a6f8 would have computed it at each call.
- `extractions` as T-P6-520 landed it still prints a sum of seconds that is a part of the share. Do not choose anything by it; T-P6-634 takes it out.

### 2026-12-29T16:33Z · obj-O2 · note, when the collection begins (the coordinator's decision), at 0 rows
- The log of the shadow mode had 0 rows when this was written, read by the same command that made this commit, so the rule was not chosen after a result.
- *The stop* has the sentence. It replaces what the entries above say of the rows of T-P6-520 ("count for misses only"): they decide nothing.
- A check that is broken off between the red run and the end of the two runs leaves a miss, as before.

**2026-12-30, a091-successor-2: claimed → dropped, by the coordinator's decision, before the 50 changes.**
- **Why the rule may be left:** "50 changes, then judge" protects against turning the skipping on too early. Without the skipping every test runs, so nothing gets less safe.
- **Why it does not pay:** `test-record.mjs extractions` at 21:04 (CET), 26 hours after the collection began: 2 of 50 changes, 3 runs of a test file that could have been skipped, no miss, none red under load. The checks saw 32 states of the front end in that time. At this rate the 50 take about four weeks. The notes were measured at 0.1 to 0.7 % of the test time of every check (T-P6-520).
- **Why the rule seldom applies:** of the 42 noted runs 3 had nothing against them. The most frequent reason is that `packages/translate/test/support/lean-probe-cache.ts` reads the clock (16).
- **Not computed:** the share that would be saved. The planted mistakes of instruction 2 were not made.
- The notes, the shadow mode and their door go with T-P6-728.
