---
id: T-P6-856
title: "A red quick check ends the long checks of the first stage that have one result for the whole"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2027-01-01T19:36Z
size: M
priority: critical-path
depends_on: [T-P6-853]
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/gate-words.mjs"
  - "scripts/lib/gate-places.mjs"
  - "scripts/lib/plan-paths.mjs"
  - "tests/check-plan.test.ts"
  - "tests/ci-scope.test.ts"
  - "tests/gate-stages.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/support/gate-world.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-856 — A red quick check ends the long checks of the first stage that have one result for the whole

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, by order of the coordinator.

## Goal

After a red quick check a round runs only what the next head can keep or what finds more that is red.

## Why

With two stages (T-P6-832) a red quick check lets all of the first stage run to its end. In two of the first seven such rounds that cost more than five minutes.

## Plan

1. The other quick checks end normally, and so do the checks of less than 100 s.
2. The first part of each suite (`front-first`, `translate-first`, `cli-first`, `drt-first`) goes on. Each of its files keeps its result, so the next head runs only what its change can affect, and every further red is known at once.
3. The long checks with one result for the whole are ended, or do not begin: `throw-free`, `outcomes`, `generality-census`, `qadi-e2e` and `lean-scenarios`.
4. A red `plan-state` ends none of them, since no long check reads the plan. This is the simple form of "unless the red check's own files are no input of theirs": a field of the table, and no question to the records.
5. The log says at the red what is ended and why, and each ended check has its own line.

## Two small repairs that go with it

- **A report is a document of the plan**, as a task file is: `.plan/reports/**/*.md` needs the checks of the plan only, on GitHub and for the net. In the three days before 2027-01-01T20:50, 2 of 79 full checks of `main` on this machine came from such a commit alone, and 2 of 69 pushes with a whole check on GitHub. A script beside a report stays code; that was 2 more on each side. The gate of a round counted all of `.plan/` as plan already.
- **A place keeps its last green commit as a base.** At 20:52 the gate of place 2 refused `--above 7f6bcc7f3`, which place 1 had found green four minutes before: the short gate of place 1 on its rebased head had written over the note.

## What it would have changed in the first seven rounds, from their logs

| Round | Red quick check | Processor time |
|---|---|---|
| Place 2, 17:41 | `plan-state` at 5 s | nothing changes. Ending them here too would have lost 1,881 s: the next round kept all five |
| Place 2, 19:04 | `plan-state` at 11 s, `static-steps` at 72 s, `guards` at 75 s | about 1,400 s saved, and what `generality-census` had used when the round was ended. `cli-first` and `drt-first` go on as they did |
| Place 1, 19:51 | `gate-readers`, asked early | nothing changes: it is no quick check, and the results are kept |
| The other four | none | nothing changes |

By the clock the round of 19:04 would not have been shorter for certain: `cli-first` ran until 581 s, and `front-first` and `translate-first` had not ended after 19 minutes. The place hears of the red after 72 s in both cases.

## Acceptance

- [x] A row: the long ones with one result are ended or do not begin, the log says it, and the others go on
- [x] A row: a red check about the plan ends none
- [x] The table names the five checks, and a new one shows in a row
- [x] A row: a long check that is red already is not named as ended
- [x] A row: a push with reports alone is `plan`, and one with a script beside them is `whole`
- [x] A row: the last green commit of a place stays a base while the place asks again on another one
- [ ] The comparison of the two orders, again on the evening of 2027-01-02


## Handoff log

### 2027-01-01T20:17Z · a091-successor-2 (obj-O3) · in-progress → review (code 99bcf73b8, branch `tsl/T-P6-856`, on a91bf5add)
- **A red quick check** ends the long checks that have one result, or they do not begin. The long checks that judge file by file go on, and so do the other quick checks. The log says at the red which ones and why.
- **A red `plan-state` ends none**, as it is repaired on main and the long results are kept.
- **Also:** a report is a document of the plan, and a place keeps its last green commit as a base.
- **Reviewed** by a4acaf9379d5cf3d7: yes at 99bcf73b8. Its finding, a check that was red already was named as ended, is repaired and has a row.
- **Green on 99bcf73b8:** eight of the nine quick checks, and gate-stages, gate-table, gate-readers, ci-scope and net. `plan-state` is red on the branch, because its base is older than the task files of this round on main; on the head of a round it has to be green.
- **Saves processor time**, about 1,400 s in the one round of the first seven where it would have acted. The clock is not shorter for certain.
- Not run: whole suites, `pnpm check`.

### 2027-01-01T21:24Z · a4acaf9379d5cf3d7 (obj-O1, reviewer) · review → done (review of the judged head 75af3ce89)
- **Reviewed:** a022256a9, 2061c0b48, 3bf0bd41b and 12cea6480, which I approved, are 4e8979fed, 564ac7a2d, 441cb7ccf and 0b4db8dcd on this head, equal by `git range-diff`.
- **The gate of place 1 is green on 75af3ce89** (21:47 to 22:23), without a red on the way. I read its records: 20 checks, all at this commit and its tree. front 416 files, 24,259 tests; features 15 files, 231; cli pins 2 files, 105; script tests green.
- **The conditions of my yes hold on this head:** tests/gate-stages.test.ts, tests/gate-table.test.ts and tests/ci-scope.test.ts ran in the green script tests, and `gate-readers` and `plan-state` are green.
- **Not shown by this round:** no quick check was red in it, so the new rule did not act. The rows of tests/gate-stages.test.ts hold it.
- **Open, by plan:** the comparison of the two orders on the evening of 2027-01-02. The box stays open, and the numbers come into this log.
- Not run: the whole cli suite, by the rule of the gate; `pnpm check`; mutation tests.

### 2027-01-02T00:11Z · obj-O3 · done → done (two rows of the tests repaired)
- **Red in the gate of place 2 at a31fefda3:** the row "a long one that is red already is not named as ended by a red quick check after it" of tests/gate-stages.test.ts. The row about the build of Lean was red here once in the same way.
- **Cause:** each row let the next check start at the last line of the command before it. The process ends after that line, so on a loaded machine the gate can see the other check end first. With a command that stays three seconds after its last line, the old first row is red with the same text.
- **Repaired** in a7b0c3c78 on tsl/O3-stages-row: both wait for the red record that the gate writes. The gate is not changed. 22 of 22 rows and the nine quick checks are green; reviewed by a4acaf9379d5cf3d7: yes.

### 2027-01-02T04:00Z · obj-O3 · done → done (a row that the protocol names with `-t`, merged)
- **On main** as e604d18db since 04:55, with T-P6-848, through place 2: the row has to be there, or vitest would run fewer rows and be green.
- **Gate GREEN** on tree 6bac1aa2b with 32 checks, no red on the way. So this round too does not show the rule of this task at work.
- **Open:** the comparison of the two orders, this evening.
- Not run: `pnpm check`, mutation tests.
