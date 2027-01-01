---
id: T-P6-817
title: "A green complete check fills the net, so main reuses again for 36 hours"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2027-01-01T09:46Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/net.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/net.mjs"
  - "scripts/run-check.mjs"
  - "tests/net.test.ts"
  - "tests/test-reuse.test.ts"
  - "tests/test-reuse-commands.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-817 — A green complete check fills the net, so main reuses again for 36 hours

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, on the order of the coordinator. It amends T-P6-749 and T-P6-791.

## Goal

Main compares all records about once in 36 hours, as T-P6-749 decided, and not every 6 hours.

## Why

The check of main reuses nothing when the net has not been full for 36 hours. The net has never been noted as full: three green complete checks in a row missed it, and after the pause of 6 hours the next one came. Each takes one to two hours and about 34,000 s of processor time.

| Complete check | Ended | Records compared, wrong | Files without a usable record |
|---|---|---|---|
| 7a4aca026 | 12-31 14:36 | 1,154, 0 | 96 |
| f9120ec8a | 12-31 20:59 | 1,232, 0 | 22 not compared or without one |
| 24a358019 | 01-01 05:01 | 1,246, 0 | 47, and 46 may |

The small parts, which should fill the net, start only while no landing runs, and there was always one. Their right of way begins when a file has waited 36 hours, and then the complete check is due already.

## Plan

1. A green complete check fills the net, however many files had no usable record. These go on the list of the files that run in every check until a comparison held (T-P6-791). Green and complete means: each test file ran in that one check, on one commit, and the check ended with 0. A file that was green only in the repeat of the red ones is not noted as compared.
2. The list is printed with its number in every check. Who is on it for more than 48 hours is named with the reason. When it is longer than a tenth of all files (and than 46), the net is not full.
3. A wrong record, and an old one that did not hold, keep the net open as before. The parts keep their limit of 46.
4. The parts may start beside a landing 30 hours after the net was last full, at low weight and giving way as before.

## Acceptance

- [x] Rows: each condition of a green complete check alone; a wrong record; an old record that did not hold; the list, its number, its names after 48 hours, its bound
- [x] What the new rule would have said of the last three complete checks, by their logs and the real `net.json`
- [x] The cost of the parts beside a landing, a day
- [x] T-P6-749 and the PROTOCOL say the new rule

## Handoff log

### 2027-01-01T10:10Z · a091-successor-2 · handoff, to review
- **Did:** a green complete check of main fills the net of the day, and a part may start beside a landing in time. Branch tsl/T-P6-817 at 4b045cc44.
- **The fault:** three complete checks in a row were green and none filled the net. The files without a usable record held it open, and the limit for them was 46.
- **The rules now:**
  1. *Green complete check:* every test file has a result of that one run, on one commit, and the whole check ended with 0 (`endsGreen`, called at the end of run-check.mjs; a run of a part never calls it). Else the net is NOT FULL, and the log says why.
  2. *Green only in the repeat:* the file is not noted as compared. The time of its last comparison stays, and its record stays too.
  3. *The list:* a file without a usable record runs in every check until a comparison held. Each check says how many of its files are on it, and names with the reason who has been there for more than 48 hours. At more than a tenth of all files (and more than 46) the net is not full.
  4. *A wrong record, and an old one that did not hold,* keep the net open as before.
  5. *Parts beside a landing:* from 30 hours after the net was last full, if something is open; before, from 36, when the complete check is due too.
- **What the new rule would have answered, by the logs of main:**
  - 7a4aca026 (12-31 14:36, 5,043 s): 1,154 files compared, 0 wrong, 96 without a record of at most 127 that may. FULL.
  - f9120ec8a (12-31 20:59, 4,134 s): 1,232 compared, 0 wrong, 24 without a record. FULL.
  - 24a358019 (01-01 05:01, 7,320 s): 1,246 compared, 0 wrong, 47 without a record, 2 green only in the repeat, whose last comparison was less than 30 hours ago. FULL.
  - **Not certain:** the logs name only the first reasons of the files without a record. If one of them had an old record that did not hold, the answer is NOT FULL.
  - With 14:36 as the time of the full net, the next complete check is due on 01-02 at 02:36. So two of these three, and the one that runs on 69c3d4596 since 09:06, were not needed.
- **net.json today:** 1,285 files, 1,252 with a time of comparison, 33 only missed, none wrong. `full` was never written. After the merge the first complete check fills it.
- **What the parts beside landings cost:** at most 4 files at a time, about 30 calls between hour 30 and hour 36. By the mean of a file in a complete check that is at most about 3,100 s of processor time in 36 hours, so about 2,100 s a day. A complete check costs 33,898 s, an ordinary one 2,324 s. They keep the low weight and end when a landing waits.
- **How long a wrong record may stay unseen:** up to 66 hours in the worst case, as before this task: a file that was compared 30 hours before the net was full, and then 36 hours until the next complete check. The parts compare a file again after 24 hours when the machine has room, which makes it less in general, not for certain. This task does not lengthen that bound. Counting the 36 hours from the oldest comparison would shorten it, and would bring complete checks more often; that is for the coordinator.
- **Mutations:** killed so far: a red run fills; a file left out fills; two commits fill; the repeat counts as compared; the list has no bound. The first and the third survived at first, since an earlier step of the row had marked every file; the steps have another order now, and both are killed. Seven more are running.
- **Open:** on 4b045cc44 the types, the tests (net, test-reuse, test-reuse-commands, kept-results, source-rows-guard, gate-readers, gate-table, random-numbers, run-check, gates-on-the-repository), the static steps and gate-readers are running. In an earlier run of the three test files three rows were red; they are repaired, and not green yet in a whole run.
- **Plan:** PROTOCOL §9.2 rule 4 and T-P6-749 say the amendment.
- Evidence: 4b045cc44

### 2027-01-01T10:39Z · a091-successor-2 · note after the review, head b2460669b
- **Found by the reviewer, repaired:** a check that became overdue between its steps and its tests ran its tests complete and filled the net, though it had reused the records of its steps. They could then count as compared for about 102 hours, and again after that. Now a check is the complete one only when it was so at its start; the row "a check that was not overdue at its start is an ordinary one" holds it.
- **Also new:** before the net is noted as full, the check looks once more whether a record was found wrong or the reuse was turned off since its tests. A row for each.
- **The 66 hours** of the first handoff hold only while the complete checks end green. A file that is green only in the repeat each time, or a main that stays red, keeps the net open. The file is then not compared for as long as that lasts. A complete check comes every 6 hours meanwhile, and says so.
- **When a file is red only where the tests share no work,** the check ends before it notes its try, so the next check of main is a complete one at once. That was so before and is unchanged.
- **Proof on b2460669b:** net and test-reuse 138 tests, and test-reuse-commands, kept-results, source-rows-guard, gate-readers, gate-table, random-numbers, run-check, gates-on-the-repository 283, all green; types, static steps and gate-readers green. All 15 mutations killed; two of them had survived on the first head.
- Evidence: b2460669b

### 2027-01-01T11:19Z · obj-O1-rev-430 · review → done (code head 8ef823587, where the branch stands on main with others)
- **Read:** the whole change at 4b045cc44, and the repair b2460669b. The three commits change the same lines in the tree of the place (57a5d19cb, 01eb5ac16, 8ef823587), on top of T-P6-728 and T-P6-815.
- **Findings at 4b045cc44, both repaired at b2460669b:** a check that became overdue between its steps and its tests filled the net, though it had reused the records of its steps; and a wrong record found while the check ends was not looked at again. The third point, that the 66 hours hold only while complete checks end green, stands in the note of 10:39.
- **Run by me at b2460669b:** the 8 rows named T-P6-817 in `net.test.ts` and `test-reuse.test.ts`, green. Three mutants: the old rule (overdue only at the tests) is killed by one row, the second look at the end left out by two; `fresh !== null` left out of `daily` alone is alive and has no effect, since `daily` is used only behind the same condition.
- **Gate of landing place 1 on c6a966aa1, 11:54 to 12:18, as the place reported it:** script-tests 113 files run and 2 reused, green (1,091 s, 5,367 s of processor time, 10.5 GiB); tests-of-the-reuse green; front 391 run and 15 reused, cli 65 run and 63 reused, drt, all green. translate had one red, the control row of T-P6-230 and 236, whose repair is on main. gate-readers did not run because of it. The place runs both again on the joined head (8eef32e83 when it asked for this entry; its last commit, of T-P6-799, has left the branch since) and merges only when they are green. This entry was written before they ended.
- **Not run by me:** the other rows and files, the types and the static steps; those are the author's and the gate's. What the new rule would have said of the last three checks, and the cost of the parts, are the author's numbers: I read how he got them and did not compute them again. Nobody ran `pnpm check` on this head.
- **Open:** whether the net is filled in practice shows at the next green complete check of main: `full` has to stand in `net.json` then.
