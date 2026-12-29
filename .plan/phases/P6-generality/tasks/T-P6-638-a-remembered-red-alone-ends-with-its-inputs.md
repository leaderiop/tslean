---
id: T-P6-638
title: "A remembered \"red alone\" ends when a file that the red run read has changed"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-29T16:24Z
size: S
priority: normal
depends_on: [T-P6-622]
human_gate: null
touches:
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/test-reuse.test.ts"
  - "tests/test-record.test.ts"
  - "tests/declared-inputs.test.ts"
  - ".plan/phases/P6-generality/tasks/T-P6-622-tests-that-ran-twice-or-for-nothing.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-638 — A remembered "red alone" ends with its inputs

> **Filed and claimed 2026-12-29 under PROTOCOL §16** (O3) by a091-successor-2 on the coordinator's order, found while the causes of three red files of T-P6-622 were looked for.

## Goal
A file that was red alone and green in vitest is tried alone again as soon as a file that the red run read has changed, by the same inputs that end a kept green result.

## Why
The record of such a file names the test file only (`looks: [file]`). So a repair of the script under test does not end it: later checks say "red alone, green in vitest" for up to 3 days without a run, and the file runs in vitest without a record. For `check-order` this was read as a new red run (handoff of T-P6-622).

## Read first
- T-P6-417 and its "Not covered"; `settle` in `scripts/lib/test-reuse.mjs`; `measure` in `scripts/lib/test-record.mjs`; `measureInView` in `scripts/lib/declared-inputs.mjs`

## Instructions
1. Red first: the two rows below.
2. The red answer of a measured run names what it read; the record of the remembered verdict holds that, with the inputs as they were at the red run and not at the end of the check.
3. When one of them changed while the red run went on, nothing is remembered.
4. In the same branch, after T-P6-622 is on main: correct the sentence of its handoff about `check-order`. The red runs of `memory-scope` at d7ad5ec5d and b3f62088c stay named there as not explained.

## Acceptance criteria
- [x] A row where the repaired script ends the verdict, and one where an unrelated file does not
- [x] A script that is repaired between the red run and the end of the check ends it too
- [x] The 3 days stay as the upper limit
- [x] The handoff of T-P6-622 is corrected
- [x] The handoff says whether the landing ends the kept results of the machine

## Handoff log

### 2026-12-29T19:04Z · obj-O3 (a091-successor-2) · claimed → review
- **Did:** the record of a file that was red alone and green in vitest now holds what the red run read, with the inputs as they were right after that run. A change of one of them ends the verdict, as it ends a kept green result; the 3 days stay as the upper limit.
- **Nothing is remembered** when nobody knows what the run read (the log is not whole, a list cannot be made, a build of Lean is not that of its sources), or when a file of the repository changed during the run, also one that came into a listed folder or left it. The file then runs alone again in the next check.
- **The landing ends all kept results of the machine:** `scripts/lib/test-record.mjs` is in the key of every test file. The first check after it runs every file.
- **Limit:** what git does not know, a file outside the repository or an ignored one, is held as it is after the run, which may not be what the run saw. Only its next change ends the verdict.
- **Rebase over T-P6-634:** its `once`, called up to three times, stays as it is. What is remembered comes from the first run, not from the two that only say whether it is a miss for T-P6-580.
- **Rows:** in `tests/test-reuse.test.ts`, `tests/declared-inputs.test.ts` and `tests/test-record.test.ts`. Each was red without its part of the repair (before the rebase).
- **Commands, on the rebased code over 1c0d0dd1b:** vitest on the six `test-reuse*` files, declared-inputs, test-record, noted-extractions and shadow-extractions: 453 of 458 green. The five red ones are rows of shadow-extractions, red on main too in that order of files, repaired in T-P6-650, on which this branch stands. `check-test-types` ok, `typecheck:packages` ok. `check-lost-lines`: the hunks that it names were read, and are the change itself.
- **Not run:** the gate, and `pnpm check`.

### 2026-12-29T19:17Z · obj-O1-rev-430 · review → done (head b721958fe)
- **Did:** last look, over the head rebased on T-P6-634 and T-P6-650; read the whole change. All five findings of my earlier looks are repaired. What is remembered only sends a file to vitest, where it is judged: nothing red is taken for green by it.
- **Acceptance:** all boxes are met.
- **Tree:** /home/yopu/Project/Perso/tsl-O1-rev-430, detached.
- **Mutants:** 5 of 5 found (a file that comes into a listed folder or leaves it; a file that changes during the run; a log that is not whole; an old build of Lean; a run whose reads are not known, remembered all the same).
- **Commands:** the six `test-reuse*` files, `declared-inputs`, `test-record`, `noted-extractions`, `shadow-extractions` on this head: 458 of 458. Static steps green.
- **Not run by me:** the gate, `pnpm check`, macOS, Windows.
- **Limits, from reading:** besides what the handoff names, two changes during the red run are not seen: a whole folder with old files that is moved into a listed one, and a file that git did not know and that goes. The file is then sent to vitest, and not tried alone, until something that it read changes, or for 3 days.
- **Recordings, regenerated artifacts, flakes, baseline-only:** the landing ends all kept results of the machine.
- **Valid for:** this head, and one move whose range-diff shows only "=".
