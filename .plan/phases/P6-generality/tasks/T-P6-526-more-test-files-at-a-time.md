---
id: T-P6-526
title: "A check takes more than 8 test files at a time while the machine is idle, if that costs no flake and no processor seconds"
phase: P6
lane: process
status: dropped
owner: obj-O3-rev-409
claimed_at: 2026-12-28T16:26Z
size: M
priority: critical-path
depends_on: [T-P6-519]
human_gate: null
touches:
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/lower-panic-classes.test.ts"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/lib/room-for-more.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "tests/room-for-more.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-526 — More test files at a time

> **Filed 2026-12-28T16:26Z under PROTOCOL §16** (O3) by obj-O3-rev-409, on the coordinator's order. It takes out of T-P6-519 all that needs a quiet computer or T-P6-371, so that the rest can land. Reviewer: af5dd0310fcfda82d.

## Goal
The time of a check after a small change of the front end is measured before and after, and a check uses idle processors when that costs nothing else.

## What is there
Branch `tsl/T-P6-519-with-room`, commits 7bcbb1f3e, fa5612f55 and 8a46bd833, approved by obj-O3-375 as code. A run always has its number of files. It takes more, up to twice as many, while the share of the processor that the queue wants idle stays idle and the memory of the run and of the machine holds the peaks of all. Only a file whose last run took 60 s at most starts above the number, so the run is soon back at it when somebody else takes the machine. It ends no file.

Why: after one comment line in the front end 383 files ran 4,266 s, 8 at a time, in 572 s, on 9 of 32 processors (T-P6-519).

## The limit
**One more load flake than with 8 files, or clearly more processor seconds, and the fixed 8 stays.** Then the three commits do not land and this task ends with its numbers.

## Instructions
1. Ask the coordinator for the quiet time, and time nothing while the reuse is off.
2. The same change of one line, 8 files and the larger number: wall time, processor seconds, files that are red and green again alone, the most files beside each other.
3. In one run let another load take the machine in the middle: how long until the run is back at its number, and what turns red.
4. The two timed criteria of T-P6-519 with the winner.
5. After T-P6-371: the repeats of the lower-panic files (about 14 s, see the study in T-P6-519), and how many files the change still concerns.

## Acceptance criteria
- [ ] The numbers of both runs of 2 are in the handoff, with the load flakes of each, and the limit above decides
- [ ] The run of 3 is in the handoff
- [ ] Two full checks of one commit on a quiet computer: the second takes less than 60 s, or the handoff names what holds it above
- [ ] The same line in the same file before T-P6-519 and after it: wall time and processor seconds of both, both lower
- [ ] After T-P6-371: the runs that the lower-panic files make twice are gone with the same faults planted, and the number of files the change concerns is written down with the imports that bring them in
- [ ] Processor seconds and wall time of both files before and after, on a quiet computer
- [ ] The processor time of an extraction before and after T-P6-485, on a quiet computer. **Below 2 % less, T-P6-485 is taken back:** it is more code that has to be right

The last criterion comes from T-P6-485, on the same day by the same decision; the two commits to compare are the one before its landing and the one after. The one before it comes from T-P6-531, moved on 2026-12-28 by the coordinator's decision; "both files" are `unsound-programs.test.ts` and `analyze-lean-replay.test.ts`. What is known so far was measured on a shared machine and is no answer to it:
- `unsound-programs`, its setup: the 470 single modules 94 s before and 40 s after, 78 and 31 processor seconds. The kept Lean answers: about 26 of 163 processor seconds less, no wall time.
- `analyze-lean-replay`: no number for the whole file before the change. After it 191 s at a load of about 50, with the two forms that the review brought back. Its row over the corpus alone takes 6.4 s before and after, when no oracle has to be built; when one has to, the row took 20.5 s before, and after the change it builds none.

## Out of scope
- What is changed in `unsound-programs` and `analyze-lean-replay`: T-P6-531. Here is only their measurement
- Records that count by their results: T-P6-520

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T03:35Z · obj-O3-rev-409 · measured in the quiet window, dropped by the coordinator: 8 stays
- **Measured** on 22d12d9f6 (more) and be8d0de0d (eight): all 1,076 test files after one comment line in the front end, no record taken, one run each.

| | 8 at a time | up to 16, reached 15 | Difference |
|---|---|---|---|
| Wall time | 992 s | 834 s | 16 % less |
| Processor time | 9,935 s | 10,742 s | 8 % more |
| Red files | 1 | the same 1 | no flake by load |

- **Decision:** the rule was "one more load flake or clearly more processor seconds: the fixed 8 stays". No flake, but 8 % more processor on a machine that others share.
- **Limit:** one run each, eight first, so the 8 % has no spread beside it.
- **The red file** is `tests/differential/evaluate-decision.differential.test.ts`, which uses the project qadi beside this one and is red on main too.
- **Kept, not landed:** the branch `tsl/T-P6-526-on-main` (22d12d9f6). Nothing of it is on main. What T-P6-587 does about large files does not need it.
