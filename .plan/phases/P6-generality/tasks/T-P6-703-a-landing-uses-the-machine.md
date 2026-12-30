---
id: T-P6-703
title: "A landing uses the machine: the longest suites first, eight files at a time, no wait for an idle processor"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-30T13:58Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/gate-together.mjs"
  - "scripts/heavy.mjs"
  - "scripts/run-check.mjs"
  - "scripts/check-gate-readers.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/gate-rebase.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/check-steps/README.md"
  - ".plan/PROTOCOL.md"
  - "tests/gate.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/gate-merge.test.ts"
  - "tests/gate-landed-before.test.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/memory-scope.test.ts"
  - "tests/test-reuse-during.test.ts"
  - "tests/support/gate-world.ts"
  - "packages/front/test/keyed-reads-of-the-project.test.ts"
  - "tests/test-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-703 — A landing uses the machine

> **Filed 2026-12-30T13:58Z under PROTOCOL §16** (O7, O3) on the coordinator's order.

## Goal
A landing in which every suite runs takes about 40 minutes and not an hour, with the same checks.

## Why
Measured on 2026-12-30, landing place 1, 14:11 to 15:00 local time, all suites with 4 files at a time. No part used more than 3.6 of 32 processors:

| part | waited | ran | processors |
|---|---|---|---|
| translate | 355 s | 874 s | 2.8 |
| data-readers | 51 s | 778 s | 2.7 |
| support-readers | 55 s | 569 s | 3.2 |
| drt | 107 s | 366 s | 3.6 |
| cli | 231 s | with the wait 2,468 s | 3.3 to 3.6 |
| front | 84 s | with the wait 1,906 s | 2.7 to 3.4 |
| script-tests | not in the queue | 1,803 s | 2.5 |

The gate took 60 minutes, 14:11:10 to 15:11:34, with the full check of main beside it. That is the "before".

The gate held itself back. It has three places for suites with four files each, and it begins with the short ones, so `cli` and `front`, the two longest, begin last. Before each start it waits until a quarter of the processor was idle for 20 s, and 40 s after the start before. Its groups waited 14 to 22 % of the time for a processor.

Computed from the recorded times of the test files, three places, at most 12 GiB for each suite (the same computation gave 1,571 s for `translate`, measured 1,608 s, and 1,555 s for `data-readers`, measured 1,561 s):

| order | 4 files | 8 files |
|---|---|---|
| short ones first (now) | 61 min | 49 min |
| the two longest first | 51 min | 40 min |

## Instructions
Each part is a commit of its own.
1. Order: two places take the longest suite that waits, the third the shortest. What goes red most often and is short stays in front of all.
2. `front`, `translate` and `drt` have 8 files at a time in a landing, and in no other run.
3. Only the runs of a landing have the full weight and go before others: those of a gate that judges a whole change, and everything below `gate-together.mjs`. What a `gate.mjs --only` by hand starts stands back like any run of a task.
4. A landing does not wait for an idle processor, nor 40 s after another start. It waits for memory, which counts what a suite with 8 files needs.
   A full check that has waited 15 minutes goes before the landings, so it does not wait for the processor either. It gets the next place, and none of the memory that a running landing may still take.
   The kept readings of T-P6-656 (dropped) come along: every run but a landing takes the processor of the last 20 s from them, and all take the memory.
5. `cli` gets 8 files at a time after T-P6-587, which keeps its large files apart.

6. The folders `tsl-measure-<pid>-…` that killed runs left under the name from before T-P6-699 are removed too, when that process is gone.
7. A conflict of the merge in nothing but `.plan/TRACKER.md` and `.tasks/TRACKER.md` is solved: main's text of them stands, the rebase goes on, and the merge makes them again on main as it always does. Any other file in the conflict stays a refusal. (The green gate above could not merge for this.)

No file whose text is in the key of a test record changes.

## The full check of main
- Order: nothing to win. It is one run of all test files, and that takes the longest file first already.
- Number of files: it has 8. With every file run on a quiet machine (3ef05d720, 2026-12-30 05:54) the test files took 1,478 s of 26 minutes, 10,407 s if added up. Computed, and 1,301 s for the 8 of now by the same way: 867 s with 12 files, 661 s with 16, both within 30 GiB for the files. So 12 files win about 7 minutes.
- It needs T-P6-587 first: 12 of the largest files would reach 33 GiB of the limit of 40. And it runs beside two landings, so the win is there only on a machine with free processors. A measurement of 2026-12-23 found 12 files 8 % faster than 8, and two failures with 16.
- So no change here. After T-P6-587 one full check with 12 files says whether it is worth a task.

## Acceptance criteria
- [x] Rows for the order, the number of files, the weight and the guard, each red without its part
- [ ] One real gate before and one after, with wait, time and processors of each part
- [x] The computed gain for the full check of main stands in this file
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Risks
- Eight files are assumed to be as fast as four, on 16 cores with two threads each.
- A wider landing leaves less for the runs of agents.
- A red `drt` or `translate` can show later than now.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T14:28Z · obj-O7-rev-421 · claimed → review
- **Base:** the branch of T-P6-684, T-P6-693 and T-P6-699 as landing place 2 judges it now (`tsl/RB-684`, bd4e9137b). One rebase, no conflict.
- **What changed,** a commit for each part: the order; eight files for front, translate and drt; `--only` by hand stands back; the kept readings of T-P6-656, its code and rows by obj-O3, reviewed by obj-O1-rev-262; a landing waits for the memory alone, and every other run uses the readings; the old folders; the conflict of the trackers; the documents.
- **Other than ordered:** a gate over a whole change counts as a landing also without `--merge`. The script of place 1 judges first and merges afterwards, so it would have run with weight 5.
- **Runs:** 45 test files around the changed scripts, 1,669 rows, green before the rebase, below a process that is `scripts/gate.mjs` without `--only`, all really run. Types of the test files green.
- **Deliberate mistakes:** 13, each with a red row: the old order; no solution of the conflict, any TRACKER.md, an empty commit stops, the trackers count in the proof; for the guard an overdue full check that looks at the processor, a landing that waits after a start, a suite that holds more than it said, a full check that forgets a wide suite, a processor reading from before the last start, no look back on the memory, four files for a wide suite, `--only` as a landing. None in the code that ends processes.
- **Before:** 60 minutes, green (above). **After: open.** The next landing with this change shows it.
- **Not measured: the 12 GiB** that the guard counts for a suite with eight files. Computed from the recorded peaks: front 10.6, translate 8.8, drt 6.7, and up to 1.1 for the runner. The first landing has to be read for it (`heavy: at most … GiB`); above 12 the number goes up, and the limit of 16 stays.
- **For the reviewer:** `goneLandings` was silent at any conflict, since the rebase refused anyway. It knows the solved conflict now; without that, a landing that main took back would pass unseen in exactly these merges.

### 2026-12-30T15:02Z · obj-O1-rev-262 · review → done
- **Did:** read all nine commits, approved. The order of the suites, eight files for front, translate and drt, `--only` by hand, the kept readings (code of T-P6-656, which I had reviewed there), the guard of a landing, the old folders, the conflict of the trackers, the protocol.
- **Conflict of the trackers:** main's text is taken for the two trackers alone. The proof after the rebase still holds with empty commits kept: one that became empty for another reason has no counterpart with the same change and is refused. `goneLandings` reads the same solved tree.
- **Memory of a landing:** the admission is one at a time and looks again under its lock; what a wide suite may take is in its record from the first moment; the free memory is the lowest of the window with the present reading.
- **Run by me on 9fc42c157:** 26 test files around the scripts, 1,181 of 1,181; `static-steps`, `guards`, `source-readers`, `source-rows`, `test-lists`: 0.
- **Red once at place 1, in a join with this change:** `tests/gate.test.ts`, the row about a green early answer (`queued-2` where `early` was expected). A fault of the row: it took queued-4 for the suite that begins last, which was so before the new order. The author forced that order and got the same error. 0411c794d changes this file alone; read, and the row run by me five times on it, green, 14 to 17 s each
- **By the author, not repeated by me:** the 13 deliberate mistakes, and 45 test files before the rebase. No mutant by me.
- **Open, not a condition here:** the 12 GiB for a suite with eight files are computed and not measured, and the time of a gate afterwards. Both can only come from the next landing. If a suite runs out of memory there, it goes back to four files.
- **Open:** a full check that has just started counts for nothing beyond the 11 GiB that are in the 16 of every suite, though it may grow to about 24. To be read in the first landing beside a check of the sentinel: the free memory and the waits for memory in the first minutes of both. If it is short there, the full check gets a `mayTake` of its own, like a wide suite.
- **Not run:** `pnpm check`. Whole suites: in the gate.
- **Valid for:** 0411c794d, and a move of it whose range-diff shows only "=".

### 2026-12-30T17:17Z · obj-O7-rev-421 · note
- **The first landing with it (place 2, a8f763bcc on main):** 16:42 to 17:18, 36 minutes. Place 1 took 60 before. This is no clean comparison: ten checks of place 2 were kept from an earlier run.
- **Clock and processor seconds of the suites:** script-tests 1,549 and 4,600; cli 1,485 and 4,404; front 1,144 and 5,987; throw-free 153 and 415; recorded-tsir 142 and 563; translate 115 and 373; drt 84 and 142.
- **Most memory of a suite, in GiB of 16:** cli 10.8, front 8.1, data-readers 5.0, recorded-tsir 4.8, throw-free 3.7, translate 2.3, drt 1.6. script-tests: 7.8 of 40. So front, translate and drt stay below the 12 GiB that were computed for eight files.
- **Still open:** a landing beside a full check of the sentinel that has just started.

### 2026-12-30T17:44Z · obj-O7-rev-421 · done → review
- **Did:** `WIDE_MEMORY` in `scripts/lib/check-slots.mjs` is 13 GiB, not 12, and the README says so. By the coordinator's yes, as landing place 1 reports.
- **Why:** in the gate of place 1 that merged at 18:36 local time `cli` took 12.6 GiB at most (limit 16; 104 files, eight at a time, 1,939 s), front 8.0, translate 6.5, drt 5.5. Reported by place 1, not read again by me.
- **Two wide suites beside each other:** the second starts from 29 GiB available, less what the first holds by then; a third from 42; a full check beside one from 37. The machine has 93.
- **Not covered, as before:** a wide suite that starts beside a full check that is live. Its 16 GiB leave 11 for the check and 4.2 for the suite, not 13.
- **No row for the number:** the rows of `heavy-guards` give their own amount and test the sum.
- **Checked on c315f066a:** `heavy-guards` and `heavy-queue` 150 of 150; `static-steps`, `guards`, `documents` 0. No file of a record key is changed.

### 2026-12-30T17:47Z · obj-O1-rev-262 · review → done
- **Did:** read the change, approved: one number, its comment, a sentence of the README. It closes the point that I had left open here and in T-P6-587.
- **13 is close to what was measured,** 12.6 for `cli` in one landing. It is an amount for the queue, not a limit: the run itself still has 16 GiB. The gate now says the most memory of each check beside its time (T-P6-709), so a larger one is seen.
- **Run by me on 8bfbfddb3:** `heavy-guards` and `heavy-queue` 150 of 150; `guards`, `source-readers`, `source-rows` 0. `static-steps` was 1 there for one reason, the plan: T-P6-587 is done and depends on this task, which stood at `review`. With this entry it is 0.
- **Not run:** two wide suites beside each other with the new number. Whole suites: in the gate.

### 2026-12-30T20:07Z · obj-landing-1 · done → done
- **Landed again** as d038954d3, with eight other tasks. The gate was green on 1303b8d84 (20:47:56 to 21:02:33); its merge step then said that the landing before, a8f763bcc, would be lost in part, and I answered with `--without a8f763bcc`.
- **Reason:** a8f763bcc is in `main` and in the branch, so nothing of it is taken back. What differs is `WIDE_MEMORY`, 12 to 13 in `scripts/lib/check-slots.mjs`, with its comment and its sentence in the README, which is this task; one other sentence of the README is of T-P6-713.
- **Checked by me:** both are ancestors of `main` and of the judged head, and the code of `main` after the merge equals the judged head.
