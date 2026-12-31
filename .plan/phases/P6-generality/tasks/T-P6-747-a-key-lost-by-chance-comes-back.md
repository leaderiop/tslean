---
id: T-P6-747
title: "A test file that lost its key by chance gets one again, and the files without a key begin beside the others"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-30T22:57Z
size: M
priority: critical-path
depends_on: [T-P6-737, T-P6-750]
human_gate: null
touches:
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/test-record.mjs"
  - "scripts/run-check.mjs"
  - "tests/test-reuse.test.ts"
  - "tests/test-reuse-changes.test.ts"
  - "tests/declared-inputs.test.ts"
  - "tests/gate-stages.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "tests/test-reuse-during.test.ts"
  - "packages/cli/test/walled-build.test.ts"
  - "packages/drt/test/stopped-worker.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-747 — A key lost by chance comes back, and no file waits for the second half

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order.

## Goal
The test part of a check is about as long as its longest file, not the sum of two halves, and a green run that lost its key by chance does not cost its file the key in all later checks.

## Why
Main's check of ed19a8663 (2026-12-30, 23:36) had a test part of 565 s: 245 s for the files that run alone, and only then 319 s of vitest for the 21 files that can have no key.
`packages/cli/test/walled-build.test.ts` alone took 313 s of the second half; the next one took 184 s.
- **It can have a key.** 10 of the 24 records it had then have one. 6 lost it to "looks behind mounts at a file whose place here is not known", which looks like a race with a folder that goes away.
- **One such loss stays.** While the text of the test file is the same, `lookUp` answers with the reason, and the file goes to vitest, where no record is made. `two-numbers.test.ts` (46 s) is there for one old compiled file.
- **The halves** are from T-P6-375: vitest starts last because a file that was red alone joins its list.

## Scope
1. Look first whether memory is a reason for the halves too (git log, T-P6-375, T-P6-587). If so, the files of both halves go through one queue with their measured memory, and do not all start at once.
2. The files that are known to have no key begin beside the others. One that was red alone still goes to vitest afterwards.
3. A green run whose reason can be chance is no reason to leave the file to vitest: it runs alone again.
4. The race of `walled-build`: show it before it is repaired. If a folder of ours is removed, repair the test rather than allow the reason.
5. `stopped-worker.test.ts` (78 s, "connects"): look at the cause; repaired here only if it is a line or two.

## What applies
- A second run alone is only for a lost key of a **green** run. A red file never runs a second time by this rule.
- A record is made only from a run that was itself traced whole.
- The files that list processes, read the load or ask git stay as they are.
- `scripts/lib/test-reuse.mjs` is in no key. Nothing that is in every key changes here.

## Acceptance
- [x] Why the halves are apart, with the commit
- [x] The race shown with a small program; no repair, by the coordinator's decision (first entry of the log)
- [x] Rows: a green run with a reason of chance runs alone again and leaves a key; a lasting reason does not; a red file does not run again by this rule; the files without a key begin beside the others and stay under the limit of memory; a file red alone still goes to vitest
- [ ] The clock of the test part of a check of main beside the calculated gain. ~~Less than half of it: it does not land~~ Decided by the coordinator on 2026-12-31: it lands with the small gain of today, and is judged on main by two things: vitest spends 0 s on files known to have no key, and no file has another result
- [ ] `pnpm check` exits 0

**2026-12-31, a091-successor-2: one more repair, on the word of the reviewer of T-P6-750.** `noteBeside` (T-P6-733) removes its note in two steps: first `owner.json`, then the folder. A gate that is killed in between leaves a note without an owner. It counts for no memory, but nothing clears it. The note goes away in one step now, with `free` of T-P6-750. The branch stands on T-P6-737, which changes `test-reuse.mjs` too.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

**2026-12-30, a091-successor-2: the race of `walled-build` is found, and the tracer stays as it is (the coordinator's decision).**
- **No folder is removed; one is just being made.** A program behind the wall asks for a folder and hears "not there". Another process makes it before the tracer looks, and the tracer finds it. `leave_there` in `scripts/lib/test-record-trace.c` then writes `lost`.
- **Shown** with a small program behind `bwrap`: one process makes 1,500 folders while another asks for each until it is there. One of two runs had no key, with 16 such reasons. With the folders made before, none of two runs lost it. The real `walled-build` was not caught in the act; but all 12 paths with this reason in the kept records are folders of a Lake build, which Lake makes from parallel jobs.
- **Why nothing is changed there:** "not there" and then "there" is a real contradiction for the tracer. Giving up the key is the safe answer, and one run more is a small price. So scope 4 ends here, and `packages/cli/test/walled-build.test.ts` stays as it is.
- **Why the halves are apart:** T-P6-375 (7fc44bbb5). A file that was red alone joins the list of the vitest run, so that run begins last. Memory was not the reason given; T-P6-587 counts it since then in each half by itself.

**2026-12-31, a091-successor-2: why `stopped-worker` has no key.** Its row `lookup` asks for the address of `localhost`. The C library finds two and opens a network socket for each to put them in order, and the tracer gives up the key for that. With the name `127.1` Node makes the same request (`GETADDRINFOREQWRAP`), and no socket is opened: shown under the tracer. One line, in this task.

### 2026-12-31T03:18Z · a091-successor-2 · claimed → review
- Did: a test file that is known to have no key begins beside the measured ones, when it was green alone before; one that is red alone still goes to vitest afterwards. A green run that lost its key for a reason that can be chance (`CHANCE` in `scripts/lib/test-reuse.mjs`) is measured again, and the line says how many runs in a row lost it. `stopped-worker` asks for `127.1` and has a key now. The note of the quick checks goes away in one step. Two rows of `gate-stages` no longer race with the gate that they watch (found by obj-O7).
- Acceptance: on 993dc4283 449 tests green in ten files, and `source-readers` green. On 0f3856614, which changes one row of `gate-stages` only: that file green, 6 of 6.
- **`static-steps` is red here** only because T-P6-737 is `done` above T-P6-723, which is `in-progress` in this tree; `check-plan` has one red row for the same reason. Both run again on the round, where T-P6-723 is `done`.
- **What the files without a key write** (the reviewer's question; the tracer over 33 of them on 993dc4283): 28 write nothing in the worktree or the git folder outside `.tmp`. `run-check` and `step-lanes` make folders with their own process number under `.reports/tmp/` and remove them. `recorded-tsir-faults`, `run-check` and `leftovers` write settings with a time stamp in the name into `node_modules/.vite-temp`; `leftovers` also writes vitest's own list of times. `lean-wall-reach` built the Lean target `TsLeanJudge`, which this tree did not have yet, under the lock that every build takes. So none writes a file that a measured one beside it reads as its input, but for that build, and a key that is lost to a build is measured again.
- In that trace `suite-record` was red, and this is no fault: my script measured it with the calendar moved 1000 days ahead, and one row compares the date with the time of a file. With the true date it was green twice, 87 of 87.
- `scripts/lib/test-reuse.mjs` is in no key, so the landing ends no record by it.
- Kind of change: local, not wide (reviewer a16a6959638695214). In place of a wide run stands the measured test part of a real check of main, in which each file without a key runs beside the measured ones and must give the result that vitest gave before. **That is not shown yet** (Open, 1).
- Not run: `pnpm check`; the clock measurement.
- Tree: base 85d4b6251 (T-P6-737). It moves with T-P6-737 onto the round of T-P6-723.
- Baseline-only: no
- Probes: none
- Regenerated artifacts: unchanged
- Flakes: the two rows of `gate-stages`, seen once by obj-O7 at a load of 84 to 89; repaired
- Evidence: 0f3856614
- Deviations: none
- Open: 1. The clock of the test part of a check of main, with the number of keys lost before and after. The gain calculated first (565 to 375-400 s) is corrected: 0 to 139 s in the last five checks, see the last entry. 2. `static-steps` on the round.
- Next: `done` waits for these two.

### 2026-12-31T04:02Z · a091-successor-2 · review: on the main that holds T-P6-723 and T-P6-737
- Base d2bcfe469. T-P6-719 had changed two of the same places in `scripts/lib/test-reuse.mjs` (the time of a second run of a declared file, and the line of a file). Both changes are kept; the other commits moved without a conflict.
- On d1c00a5ee: `static-steps` and `source-readers` green; 713 tests green in eleven files (test-reuse 111, test-reuse-changes 21, test-reuse-commands 12, test-reuse-during 19, declared-inputs 32, heavy-guards 91, gate-stages 6, kept-results 43, made-record 32, check-plan 270, stopped-worker 76). `stopped-worker` has a key now.
- So open point 2 is closed. The clock of point 1 is what is left.

### 2026-12-31T04:08Z · a091-successor-2 · review: the numbers before the landing
- By the coordinator (2026-12-31): this lands on numbers that load does not change; the clock follows on main. The source is the 13 newest full checks of main with a whole test part, 617dd05ad (2026-12-30, 16:34) to c9afb7188 (2026-12-31, 04:56).
- **Files that lost their key by chance and went to vitest for it:** 86 runs in these 13 checks, 4,690 s of run time of the files. After this task each of them is measured again, so the run is not saved but moved, and gives a key back. Saved is the repetition: 10 runs with 227 s, all in 84346520d. Processor time per file is not in these logs.
- **Keys lost by chance:** 17 to 74 in each check until 84346520d, and 0 in each of the 7 checks since d01543191. So this half of the task saves nothing at present; it is a guard for the next time.
- **The second half has become short by itself.** Its clock was 319 s in ed19a8663, from which the gain was calculated. In the five checks since: 71, 139, 10, 188 and 23 s. The 10 and the 188 s are one file each that was red alone, and stays there. So for these five the calculated gain is at most 71, 139, 0, 0 and 23 s, not 165 to 190 s as calculated first. The reason is that most files without a key had a changed input and were measured beside the others anyway (25 to 37 in each of the five).
- **The clock on main, by obj-O3:** the test part of the first two full checks after the landing, beside the last two before it, and in each the time of vitest for files that are known to have no key. The last must be 0; the whole test part also depends on what changed.
- **Same result beside the measured files as in vitest.** The 13 logs already show it for the traced run: 111 files without a key were green alone beside others; 98 of them were also green in vitest in another of the 13. For 86 of these the number of tests is one and the same everywhere. For the other 12 it differs between the commits; each has a number that was seen both ways, and for `tests/gate-table.test.ts` vitest also had 52, which no run alone had (alone: 43, 51, 57, 58). The logs do not say why. New here is only that a file known to have no key runs there without the tracer.
- **Where the log of a gate or a check of main shows it:** ` ✓ |project| <file> (N tests) …ms alone, … no key: <reason>` for each such file, and no line ` > |project| <file> runs in vitest: <reason>` but for a file that was red alone, was green only with another date or at a later try, or is in tests/known-failures.json. The last line is `test-reuse: N test files: … ran alone, M run in vitest`. The gate runs them that way: in `script-tests.log` of landing place 2 there are 10 lines of the second form today. The line does not say whether the tracer was there.
- **Changed after this entry:** the row about the note of the quick checks ends its command in the way that the guard of T-P6-483 asks for; `guards` was red for it, and I had not run `guards` on this branch before. A file that runs without the tracer and is green only at a later try says so in its line, as the traced run does (found by the reviewer); one row.

### 2026-12-31T04:23Z · obj-O1-rev-262 · review → done
- **Approved:** 7dc824aa6, on d2bcfe469.
- **Kind of change:** local. **Whole suites: in the gate.**
- **Read:** the whole difference, and each later commit by itself. My findings are repaired in ae8397fca and 7dc824aa6: a file without the tracer that is green only at a later try says so in its line; the call in the row about the killed gate has the limit that the guard asks for, and the row tells that kill from the end of the limit by `gate.error`; the numbers of the entry are what the logs show.
- **By the author, green on 7dc824aa6:** the gate's parts `guards`, `static-steps`, `source-readers` and `source-rows`; 676 tests in eleven files: heavy-guards 91, test-reuse 112, test-reuse-changes 21, test-reuse-commands 12, test-reuse-during 19, blocking-calls-guard 38, declared-inputs 32, gate-stages 6, kept-results 43, made-record 32, check-plan 270. `stopped-worker` 76 on d1c00a5ee; no commit since then changed it or its source.
- **By me:** the 13 full checks of main from 617dd05ad to c9afb7188, counted with a script of my own. 111 test files without a key were green alone, and 98 of them were also green in vitest in one of these checks. One such file was red alone, once (`verify-shipped-build` in bae6494f3), and that way to vitest stays. I ran no test of the task.
- **Not shown before the landing:** these files beside the others without the tracer, but for the rows of the task. The gate that lands it runs them so, and its log is the proof: a line ` ✓ … alone, … no key: <reason>` for each, and none ` > … runs in vitest: <reason>` but for the exceptions that the entry of 04:08Z names.
- **The gain is small today:** 0 to 139 s in the five checks before the landing. That it lands all the same is the coordinator's decision of 2026-12-31. The clock on main is still open, and obj-O3 measures it after the landing.

### 2026-12-31T06:46Z · a091-successor-2 · note: the clock on main
From the logs of the last two full checks of main before the landing and the first two after it, all green:

| check | test part | files that ran alone | their time together | files in vitest | their time together | clock of vitest |
|---|---|---|---|---|---|---|
| a2d64b93c, before | 263 s | 23 | 302 s | 19 | 844 s | 162 s |
| c4170510b, before | 880 s | 101 | 3,890 s | 21 | 465 s | 91 and 50 s |
| 7ce07623d, after | 528 s | 67 | 1,865 s | 0 | 0 s | none |
| 45b3246a9, after | 308 s | 53 | 1,445 s | 0 | 0 s | none |

- Files known to have no key took 0 s in vitest in both checks after the landing. The calculated condition holds.
- **The whole test part shows no gain by itself:** 263 and 880 s before, 528 and 308 s after. How many files had to run differs too much between the four. What is gone is the part that vitest ran after the others, 162 and 141 s of clock in the two checks before. How much longer the files beside each other take for it is not measured.
- No file has another result: each file without a key that ran in both ways has a number of tests that was seen both ways, but for `tests/gate-table.test.ts`, whose rows became more between those checks (51 and 52 in vitest on older commits, 57 and 58 alone since).
- One key was lost for a reason that can be chance (`proven-needs-every-step`, 508 s, in 7ce07623d). None in 45b3246a9.
- In the gate that landed it, `script-tests` sent 0 of 459 files to vitest; 30 without a key were green alone.
