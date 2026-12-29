---
id: T-P6-580
title: "A test file whose noted extractions all give the same is skipped after a change of the front end, if the shadow mode shows no miss and it saves enough"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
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
**A single miss without a repaired cause means no skipping.** A miss is a file for which the extractions would have stood and which was red, or had other counts. A repair of the rule starts the 50 changes again. One wrong "would have stood" of the looser rule (`write.ts` beside the doors) puts the strict one in its place.

## Instructions
1. **Collect.** `node scripts/test-record.mjs extractions` reports what the checks and gates have written down. At least 50 different changes of the front end, and at least one day of landings, without a miss. An `open` file (red, and its run does not say what its programs give) counts as a miss until its programs have been asked again.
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
