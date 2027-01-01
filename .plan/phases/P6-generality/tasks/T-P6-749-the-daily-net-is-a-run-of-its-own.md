---
id: T-P6-749
title: "The daily run without reuse is a run of its own, goes on where it was ended, and counts only what it compared"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-30T23:41Z
size: M
priority: critical-path
depends_on: [T-P6-747]
human_gate: null
touches:
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/run-check.mjs"
  - "scripts/heavy.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/net.mjs"
  - "scripts/lib/net.mjs"
  - "scripts/lib/run-marks.mjs"
  - "scripts/lib/live-reporter.mjs"
  - "scripts/lib/leftovers-setup.mjs"
  - "scripts/lib/record-key.mjs"
  - "scripts/lib/plan-paths.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/net.test.ts"
  - "tests/source-rows-guard.test.ts"
  - "tests/run-check.test.ts"
  - "tests/test-reuse.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "tests/heavy-queue.test.ts"
  - "scripts/gate.mjs"
  - "tests/gate-main-moved.test.ts"
  - "tests/gate-together.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-749 — The daily net is a run of its own, and it really compares

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order. After T-P6-747 and T-P6-743, before T-P6-744.

## Goal
Once a day every test file runs without reuse and is compared with its record, as today. That run no longer stands between a landing and its push, and a day counts as covered only when the files were really compared.

## Why
From the logs of main's checks since 27 December:
- The complete run took 47 to 84 minutes (five runs, median 66). A green check that reused at least 900 files took 7 to 39 (30 runs, median 17), one that reused fewer than 130 took 26 to 76 (15 runs, median 58).
- **Three of the five complete runs compared 0 records** (b011d9d92, 6c712532b, 3a7fdc479). No record held for their tree. The one that was green (6c712532b) counted as the net of its day all the same. That is a hole, not only a delay.
- The other two found wrong records: 2 of 952 (c7b8a4ebf) and 1 of 1,039 (9c71f40be). So the net stays.

## Scope, with the coordinator's decision of 2026-12-31
1. **As loud as today.** A wrong record writes `OFF` and is dropped, and any red of the complete run stops the sentinel like a red main. The sentinel is a script of the coordinator outside the repository: this task gives the lines, the coordinator puts them in.
2. **It cannot be forgotten.** When the net has not been full for 36 hours, the check after a landing is the complete one, as today.
3. **It counts only what it compared.** The log says how many files were compared and how many were not.
4. **The check of main goes first.** Before 30 hours the complete run gives way to it. After 30 hours it is not ended any more.
5. **Load.** It runs on the newest green main in a worktree of its own, at low weight, and starts only when no gate runs. After 30 hours it has the normal weight of a full check.
6. **A run that gives way loses nothing.** Each file that was compared and held is noted with the time. The next start goes on with the files whose comparison is oldest or missing. The net is full when every file that can have a key was compared within the last 30 hours. A new record of a real run counts as compared at that run.

## To find out before the code
- **What a new record proves.** An ordinary run alone may use kept answers of Lean, and its tests may share work (`TSL_TEST_FRESH` is not set). The wrong record of 9c71f40be was of a file that was red only in the complete run. So a new record cannot stand for that part of the comparison without more. To answer with the code: which records come from a run that took nothing kept, and whether only those may count.
- **How large 6 becomes.** The files would run in parts, each with its own comparison. When that makes the code much larger, the coordinator hears it before it is built.
- **The check-steps.** The complete run makes them all again too. Where they stand in the net, and what notes their time.

## The cost, to be stated here before the review
Processor time a day, beside today's. Today the complete run takes the place of one ordinary check, so the new cost is at most one ordinary check a day, and less with 6. Processor time was in no log so far. It is measured on the complete run of 3a0486f44 (2026-12-31, 00:12), and on an ordinary check after it.

## What may be lost
A wrong record can let something through to GitHub for up to 30 hours and the length of a run, where it is about 23 hours now. The commit on which the complete run finds something is pushed already.

## Acceptance
- [x] The answers above are in the log, each from the code
- [x] Rows: a check of main reuses while the net is full; after 36 hours it is the complete one; a run without records to compare fills no net; a run that was ended goes on with the files that are left; a wrong record in a part turns the reuse off and is red
- [ ] The lines for the sentinel are handed to the coordinator
- [x] PROTOCOL §9.2 says where the complete run is
- [ ] Clock and processor time of one real day, before and after
- [ ] `pnpm check` exits 0

**2026-12-31, a091-successor-2: the open questions, answered from the code, and the design.**

*What a new record proves.* Not enough. A file that runs alone in an ordinary check gets no `TSL_TEST_FRESH`, and Lean's kept answers count (`FRESH_TESTS` is set only in the complete run). `settle` says so itself: a record is "from a run whose tests may use the work of another, and says nothing about one without". So a new record does not count as compared. Only a run with `FRESH_TESTS` counts, and only for a file whose record counted for that tree and gave the same number of tests. This is stricter than point 6 of the scope.

*How large 6 becomes.* Small, when the net runs in parts from the start. A part is some of the files, oldest comparison first, for a few minutes. It is an ordinary vitest run with `FRESH_TESTS`, and `settle` judges its files as today. After a part, the time of each file that held is noted. Giving way means that the next part does not start. No run is ended for it, so nothing is lost, and no half-finished run has to be understood. A part that is killed is covered already: its marks end the records of the files it was working on (T-P6-589).

*What parts lose.* Files that share a worker (`isolate: false`) meet only those of their own part. The complete run does not fix who meets whom either. The files are mixed anew each day, so other pairs meet.

*The check-steps.* They are one part of their own, all made again, with one time noted. The net is full when this part is within the 30 hours too.

*Why three of five runs compared nothing.* They ran on a commit whose files had no record yet. The net runs on the newest main that an ordinary check has found green, so that check has just written the records. A file without a record for that tree is not compared, is named in the log, and keeps the net from being full, unless it can have no key.

*Processor time.* The complete run of 3a0486f44 was green at 02:17:21. It used 33,898 s (last reading 02:17:20), on a busy machine. 1,168 records would have been used, and 0 of them were wrong. An ordinary check (b06676280, 02:23, with 1,171 of 1,234 test files reused) used 2,324 s, a fourteenth of that.

**2026-12-31, the coordinator agrees to the design, with four conditions.**
1. A file that is red in a part runs once more alone in the same mode first. Only a second red, or a red with another value than the record, stops the sentinel; a mere time limit under load does not. A wrong record is always reported, with both values, and dropped.
2. It cannot starve: when a file with a record in use has had no comparison for 36 hours, the next part starts even while a gate runs, at the lowest weight, and says so in the history.
3. Every part writes how many files it compared, how many are still open and the oldest age. "0 compared" is never shown as green.
4. Which files share a process in a part is written down, or follows from a seed that is, so that a red which comes only from that mix can be made again.

**What this loses against the complete run of today:** test files share a process only with files of their own part. A fault that needs two files of different parts in one process is found only on a day when both are in one part.

**2026-12-31, the coordinator adds a condition.** A part must not hold up the check of a new commit of `main`, because that check decides the push. When a new commit comes, the part stops after the test files that run then, keeps what it compared, and gives way.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T06:50Z · a091-successor-2 · claimed → review
- Did: `node scripts/net.mjs` runs one part of the net under the records, some test files or all check-steps, with nothing kept, and compares; `--state` says how it stands, `--again <mix> <file>` runs the files that shared a process together again. The state is in `net.json` beside the records (`scripts/lib/net.mjs`). When the net was not full for 36 hours, the next check of main compares everything itself. A part gives way (`scripts/lib/run-marks.mjs`, `live-reporter.mjs`, `leftovers-setup.mjs`): the files that run then end and count, the others do not begin.
- **Two faults that only the real part showed, both repaired:**
  1. A plan commit ended a part that waited in the queue. In 48 hours, 90 % of the gaps between commits of main were 203 s or less, so hardly any part would have begun. Now a commit of plan documents alone ends no part, a part that is late keeps its place in the queue, and the net runs in a worktree of its own beside the sentinel, so no check waits for it. `isPlanDocument` moved to `scripts/lib/plan-paths.mjs`, or the net would load the table of the gate.
  2. The queue ended a part for a landing that waited longer than 60 s (T-P6-662) and started it again later. A part keeps no records, so 30 green files were lost. Now the queue asks it to stop, once something of it has begun, and it does not start again. The price: it can stay beside the landing, at low weight, as long as its running files take.
- Acceptance: on be453b4b0 the gate parts `static-steps`, `source-readers`, `guards` and `source-rows` green, and 676 tests in 9 files, none in vitest: test-reuse-commands 18, declared-inputs 32, net (from its record), heavy-queue 63, heavy-guards 91, memory-scope 79, suite-record 87, run-check 29, check-plan 270. On 701fd47c8, before the change of the queue: 824 tests in 16 files, with test-reuse 115, made-record 32, gate-table 58, gate-readers 35, ci-scope 48, gate-together 40, gate-together-made 37.
- Red before: the rows of the plan commit and of the late part with the net as it was, the row of the queue with `scripts/heavy.mjs` as it was.
- **The real part is not shown yet.** Three tries on main, each beside landings, compared 0 files: the first two for fault 1, the third for fault 2. The third ran 30 files green and none red before it was ended; no record was found wrong. The fourth, with both repairs, waits in the queue. Its numbers follow here (the coordinator, 2026-12-31: the green rows are enough for the review, the real part may come during it). It runs with main's own `record-key.mjs`, `leftovers-setup.mjs` and `declared-inputs.mjs`, or no record would count; so the file that says who shared a process is empty there, and that a file is held back is shown by the rows alone.
- Cost: a complete run used 33,898 s of processor time (3a0486f44), an ordinary check 2,324 s (b06676280). The parts do the same work spread over 30 hours, and what is lost when a part is killed comes on top.
- The first check of main after the landing is a complete one: the net has no state yet, and `record-key.mjs` and `leftovers-setup.mjs` are in every key. So it does not land right before other landings.
- The lines for the sentinel are with the coordinator. They come in after the landing. Tried with a stand-in for the net (exit codes 3, 6 and 1; one part at a time; the lock of the sentinel is not inherited), not in the real sentinel.
- Kind of change: local, not wide (a16a6959638695214).
- Not run: `pnpm check`.
- Tree: be453b4b0 before this entry; base 45b3246a9
- Baseline-only: no
- Probes: none
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: be453b4b0
- Deviations: none
- Open: 1. The real part. 2. Clock and processor time of one real day before and after: measured by obj-O3 after the landing.
- Next: T-P6-765 stands on this branch.

### 2026-12-31T08:11Z · a091-successor-2 · review, after the first reading
- Three commits since the entry above:
  1. 57b62da2e, a fault that the reviewer a16a6959638695214 found: when the process of a running file died while another file was held back, the part never ended. vitest reports a dead process only after all files have ended, and the held one is among them. Now each file writes its process number, and the reporter looks every second whether it lives; after two looks without it the part ends, is red, and nothing of it counts.
  2. 2f040c76f, a fault that the fourth real part showed: the file whose age let the part start beside a landing was not among those that ran before it gave way, for vitest runs `features/` after all others. Now a part that starts beside a landing takes only what has waited 36 hours, the longest wait first, at most four files, which begin at once; a file of `features/` goes alone.
  3. e6596250e: two type errors of 2f040c76f, and the name of the row of 57b62da2e in the guard of the source rows. Both were red in the gate parts first.
- **The real part of files, fourth try** (code of be453b4b0, main 80d5f6629, seed 1759659821): 8 of 39 files compared, 0 records wrong. It gave way because a landing had waited longer than 60 s; a commit of main came while it stood in the queue, and it kept its place. 1,966 s on the clock, 1,456 s of them in the queue; 879 s user and 190 s system time; at most 6.8 GiB.
- **The real part of files with the new rule** (code of 2f040c76f, which differs from e6596250e only in `null` for `0`; main c18502b22, seed 1620051890): the late file `features/authorization.steps.test.ts` went alone and was compared, 1 of 1, 0 wrong. Three commits of main came while it stood in the queue beside a landing, and it kept its place. 696 s on the clock, 683 s of them in the queue; 16 s user and 20 s system time; at most 0.8 GiB. It was not asked to give way.
- **The real part of the check-steps** (code of be453b4b0, main a30e74fa9): 103 of 103 ran and passed, nothing reused. 2,876 s on the clock, 1,035 s of them in the queue; 2,790 s user and 465 s system time; at most 12.8 GiB. The three later commits change nothing in such a part: they touch the choice of test files (`nextPart`) and how the reporter of vitest holds files back; the branch of `scripts/net.mjs` for the check-steps and what it takes from `run-marks.mjs` (`begunOf`, `doneOf`, `STOP`) are the same.
- In these trials I set the age of one file, or of the check-steps, by hand, so that the part was late. The state file of the trials is removed.
- Acceptance on e6596250e: `static-steps`, `source-readers`, `guards` and `source-rows` green; 1,098 tests in 12 files: test-record 262, check-plan 270, test-reuse 115, heavy-guards 91 (from its record of be453b4b0), suite-record 87, memory-scope 79, heavy-queue 63, kept-results 43, declared-inputs 32, run-check 29, test-reuse-commands 19, net 8.
- Red before: the row of 2f040c76f with `scripts/lib/net.mjs` of 57b62da2e, 1 of 8 red, that one. The row of the dead process was seen to hang with a first form of the repair; I did not run it on 40e4c5a50.
- Open: one real day of clock and processor time, before and after, by obj-O3 after the landing. The sentinel lines go in after the landing, by the coordinator.
- Evidence: e6596250e
- Not run: `pnpm check`.

### 2026-12-31T08:12Z · obj-O1-rev-262 · review → done
- **Approved:** e6596250e, with the handoff bed801b4d.
- **Kind of change:** local: scripts and their tests. The gate runs the suites that it asks for on such a change; the sentinel runs the rest.
- **Read:** the whole change, and each of the three later commits on its own.
- **By me on 57b62da2e:** the hang that I had found. With a file whose process dies while another file is held back, the part ends after 7 s and is red; the normal case still gives way. 2f040c76f and e6596250e I judged from reading.
- **By the author on e6596250e:** the four gate parts, and 1,098 tests in 12 files, green. heavy-guards (91) counts from its record of be453b4b0.
- **Real parts, by the author:** 8 of 39 files compared before it gave way; one late file with the new rule; the check-steps, 103 of 103. No record was wrong. They ran on the code that the handoff names, not all on the last head.
- **Not shown by a real part:** that a part gives way under the new rule for the choice of files. The rows show it.
- **Open, by obj-O3 after the landing:** clock and processor time of one real day. The lines for the sentinel go in after the landing, by the coordinator. Until then the net is not in use, and this entry does not say that it is.

### 2026-12-31T10:13Z · a091-successor-2 · note, two more commits for the landing
- By the coordinator's word, two repairs about an ended gate travel with this task, for the gate's files then change once.
- **1. A row that was too strict:** `tests/gate-main-moved.test.ts`, "ending it ends the gate of the merged tree, and nothing is merged", was red twice today under load (e4e663dfd, a1a72c364). An ended `gate.mjs --merge` signals the gate of the merged tree and exits without waiting for it. That one lived up to 2.0 s longer at a load of about 100, and the row gave it 500 ms. Now the row waits until it is gone. What the row asks stays the same.
- **Can an ended gate still move main?** Tried with throwaway rows on d7e27a670:
  - `gate.mjs --merge` ended while the last check runs or up to 400 ms after it (8 trials), and `gate-together.mjs` ended before its merging gate has asked whether its caller lives (2 trials): main does not move.
  - `gate-together.mjs` ended inside the merge (5 trials): the merge is finished whole and the log says MERGED, though the caller sees 143. Every check was green.
- **2. A fault in `scripts/gate.mjs`:** when main has gained code, a second gate merges, and a signal went to the whole process group of that one, the git command of the merge included. Main had moved, the log said `REFUSED: git merge --ff-only ... failed`, or the same of the commit of the trackers, which then stayed changed in the primary checkout. Now:
  - the first gate signals the second one alone, which ends its own checks and finishes a merge that it has begun;
  - MERGED is said as soon as main has moved, before the trackers, with the command that takes back what this merge added, from main as it was just before;
  - what fails after that says `<task> IS MERGED, but ...` and never REFUSED, with exit code 3 as before.
- Four rows, in throwaway repositories: ended just after git has moved main and before the commit of the trackers, each with the first gate signalled and with the whole group of the second one, as the end of a scope does it. All four are red with `scripts/gate.mjs` of 50065582e: the log says REFUSED.
- `tests/gate-together.test.ts`, "main gains a commit of a branch while the merge waits for its lock", asked that no revert command is printed at all, and was red for the new one. It now asks for exactly that one command, whose range begins at the commit that main had by then: nothing of somebody else is in it.
- Not covered: SIGKILL of git itself in the middle of the merge. And a limit that was there before: when git is ended after it has written files and before it has moved main, main stays, the log rightly says REFUSED, and the primary checkout can be left with changed files.

### 2027-01-01T10:10Z · a091-successor-2 · note, amended by T-P6-817
- **The net was never full.** Three green complete checks of main in a row did not fill it (7a4aca026, f9120ec8a, 24a358019), since files without a usable record held it open, the last time 47 where 46 may. So main compared everything again after each pause of 6 hours, and not once in 36.
- **From the merge of T-P6-817 on:** a green complete check fills the net; the files without a usable record go on the list of T-P6-791, whose length is said in every check and is bounded by a tenth of all files; and a part may start beside a landing 30 hours after the net was last full. "It cannot starve" stays true, with 30 hours in that case.
- The rules and their rows are in the file of T-P6-817.
