---
id: T-P6-452
title: "A test file that leaves a process alive holds its traced run for ever, and nothing names it: the run ends what is left, is red, and names the file and each process"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-28T00:17Z
size: M
priority: normal
depends_on: [T-P6-444]
human_gate: null
touches:
  - "scripts/lib/shared-modules.mjs"
  - "tests/test-reuse-modules.test.ts"
  - "packages/front/test/sweep-program-reuse.test.ts"
  - "scripts/lib/leftovers.mjs"
  - "scripts/lib/leftovers-global.mjs"
  - "scripts/lib/leftovers-setup.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "tests/gate-table.test.ts"
  - "tests/declared-inputs.test.ts"
  - "scripts/lib/test-record-trace.c"
  - "scripts/lib/test-record-run.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/live-reporter.mjs"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/lib/load-flakes.mjs"
  - "scripts/lib/known-failures.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/heavy.mjs"
  - "scripts/run-check.mjs"
  - "scripts/check-steps/README.md"
  - "vitest.config.ts"
  - "tests/leftovers.test.ts"
  - "tests/last-words.test.ts"
  - "tests/type-errors-open.json"
  - "tests/test-record.test.ts"
  - "tests/test-reuse.test.ts"
  - "tests/shadow-extractions.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/run-check.test.ts"
  - "tests/run-check-known-failures.test.ts"
  - "packages/front/test/support/kept-checker.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-452 — A process that a test leaves behind is named

> **Filed 2026-12-28T00:17Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

> **NEVER OUTSIDE THE CLOSED BOX, by anybody, also not later** (coordinator's order, 2026-12-28): a mutant that drops or weakens the test "is this process mine?", `TracerPid` in `end_all` of `scripts/lib/test-record-trace.c` or the mark in `marked` of `scripts/lib/leftovers.mjs`. It would end every process of this user that it can see. A worktree of its own is not safe either. In the box it waits for the owner's answer, as all mutants of this task.

## Goal
A test file that leaves a process alive is red within seconds, and the message names the file and the process.

## Why
In the night of 2026-12-28 `tests/worker-result.test.ts` (T-P6-446) held the gate of a landing for about 11 minutes, until a person ended the processes it had left. The tracer waits for every descendant, so its run never ends. The log only counted seconds. Outside the tracer nobody sees them: 56 such processes of two worktrees were alive.

## Read first
- `main` of `scripts/lib/test-record-trace.c`, `measure` of `scripts/lib/test-record.mjs`, `scripts/lib/memory-scope.mjs` (T-P6-444), T-P6-391.

## Instructions
1. Red row first: a test file that starts a process, does not end it and passes.
2. A traced run: when the runner of the tests has ended and descendants are alive after a short time of grace, the run ends them, is red, keeps no record, and names the test file and the command line and the age of each. Measure what good runs need, and take the grace from that.
3. A run of plain vitest notices them too. Say how, and what it cannot tell (which file of a run with several workers).
4. A single file has a limit on its time, far beyond its recorded time; the message has the name of the file. No limit is so near that a busy machine makes a good file red.
5. Only processes that the run started are ended.

## Acceptance criteria
- [x] Rows for 1 to 5; hand mutants
- [x] Hand mutants of `packages/front/test/support/kept-checker.ts` as T-P6-477 changed it (owed by that task, which lands without them; like those above they wait for the owner's answer, and nobody runs them before)
  - Run on 2026-12-28 in the closed box, as the user allowed for these 18 alone: 10 caught, 8 not (k1, k6, k8, k9, k12, k16, k17, k18). Six of the eight have a row now and are red with it, again in the box (3b1f15324). The line of k1 is covered by those beside it and is taken out there.
  - k8 is caught (box, 2026-12-29, the entry of 18:45Z in T-P6-477). Before that:
  - **k8 open:** by reading red in `packages/front/test/extract-cache.test.ts` ("no program is opened in the kept checker"), not run. The user is asked.
- [x] The measured time that good runs need after the end of the runner
- [x] Which test files of today leave a process, and what was done about each
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T03:30Z · obj-O3-375 · claimed → review
- Did: when the tests of a file that runs alone under the tracer have ended, `trace -g` gives what is left 5 s, ends it, and the file is red: `LEFT ALIVE` with the file, and the number, age and command line of each process. It has no green record (`scripts/lib/test-record-trace.c`, `test-record.mjs`, `test-reuse.mjs`).
- Did: every other run of vitest finds them by a variable that children inherit, with the test file in it (`scripts/lib/leftovers.mjs`, `leftovers-global.mjs`, `leftovers-setup.mjs`, `vitest.config.ts`). Only processes that the run started are ended.
- Did: a file that runs alone has a time limit, ten times its longest recorded time, 15 minutes at least, 30 for one never seen. In 8,915 records of 961 files the longest run was 682 s.
- The grace: in 274 green files that ran alone on a machine with 1 to 3 % idle, 258 had no process left at the end of the tests, and in the slowest the last one was gone after 23 ms.
- Files that leave a process: none in the 278 that were looked at, of 800. The run was stopped, because it held a place that a landing waited for. The other 522 (list: `.tmp/census-left.txt` of the worktree) are still to be run.
- Acceptance: on the head that is stacked on T-P6-447, 25 runs of test files (10, then 15, some in both) are green, the second with 754 tests. In the first one row of 495 was red, from T-P6-447, and is repaired there.
- Probes: NO HAND MUTANTS. The permission check denied the command that would have run 19 of them in a worktree of their own; the owner has been asked. Until there is an answer nobody runs them, by any other way either. The review of the rest can begin.
- Flakes: one row of `tests/leftovers.test.ts` looked for an ended process a few ms too early; it now waits until it is gone.
- Deviations: 1. A plain run of vitest cannot see a process whose environment a test made by hand; the message of a red run says so. 2. A run that is killed outright looks for nothing. 3. A process that systemd starts as a service is not seen; no test starts one.
- Open: the hand mutants; the 522 files.
- Next: lands together with T-P6-447, just before the daily run of 2026-12-29: both end all records once.

### 2026-12-28T04:05Z · obj-O1-rev-262 · review
- Result: approved up to 62a3f3871, except for what I repaired (that part needs a reader who is not me), and on the condition that the files not yet looked at are run before the merge.
- Checked: what is ended. By the mark: a child, a stopped one, one in a scope of its own. Not ended: a process without the mark, one of another run, one that has the mark only in its arguments or in the value of another variable, a service of the session. By the tracer: only what it traces; a process beside it lived on.
- Repaired, rows first and seen red:
  1. A process whose first thread had ended was ended without a word, and the file was green: the tracer skipped it as dead, and `errno` of `waitpid` was changed by the search. It is named now, exit 124.
  2. The limit of a file with a record was 15 minutes, half of what every file had before. With weight 5 on a full machine and no recorded answers of Lean that is near: the longest good run was 605 s, of a file that also took 5 s. It is 30 minutes now, or ten times the longest.
- Open: 1. A nested run of vitest that is killed outright leaves processes with a mark of its own, which the outer run does not find. 2. No hand mutants, by anybody: the permission check denied them and the owner has not answered. Of the rows, only those of my repairs were seen red by me. 3. The files not yet looked at.

### 2026-12-28T03:40Z · obj-O3-375 · review → review
- **Open criterion:** "Rows for 1 to 5; hand mutants": the rows are there, the hand mutants are not. The criterion stays as it is.
- Why: the permission check denied the one command that would have run them (for T-P6-452, as a destructive or unwanted action). The coordinator asks the user. Until the user answers, nobody runs hand mutants for T-P6-447 or T-P6-452, in no other way either, and neither task is done.
- Reviewer: a16a6959638695214, for all the rest.

### 2026-12-28T04:05Z · obj-O3-375 · review
- Read and approved: the repairs of obj-O1-rev-262 (62a3f3871..f645bb029): the process without its first thread, `errno` of `waitpid`, and the limit of 30 minutes at least.
- Run on that code with the two notes on top (d731e439b): 6 test files, 358 tests, green.
- Still open before the merge: the hand mutants (the owner's answer), and the files not yet looked at, which are running.

### 2026-12-28T05:42Z · obj-O3-375 · review
- Files that leave a process: **none**. The files not yet looked at have been run alone under the tracer, at weight 5, and the feature files through vitest. With the 278 from before, every test file has been looked at once, so nothing had to be done about any.
- Red in that run, for other reasons: `declared-inputs` (it cannot run alone, by design), `evaluate-decision.differential` (a known failure), `drt-mutation-key` (repaired in the landing of T-P6-415), one row of `leftovers` that did not expect colours (repaired in 2805702e8), and three rows that met their time limit, see T-P6-447.
- Still open before the merge: the hand mutants (the owner's answer), and a reader for 2805702e8 and the commit of this entry.

### 2026-12-28T09:45Z · obj-O3-375 · proposal: how hand mutants of this task would be shut off
**Nothing of this has run.** It is written for the user, who decides whether any hand mutant runs. Until then nobody runs one, in any way. The permission check has refused them twice: first those of this task, then on 2026-12-28 a list for `kept-checker.ts` of T-P6-477, which ends no process but its own checker.

**The danger.** The code of this task ends processes: `leftovers.mjs` ends what carries the mark of a run, `test-record-trace.c` ends the descendants of a run, `memory-scope.mjs` a tree of processes. A mutant can be wrong in just the condition that says which process is meant. On the open machine it could end any process of this user: other agents' runs, the sentinel, the session itself.

**The box.** The whole runner, tests and mutants with it, starts inside one `bwrap` (installed, version 0.12.0):

| Way out | How it is closed |
|---|---|
| A signal to another process | `--unshare-pid --proc /proc`: a process namespace of its own. The kernel finds no process outside it, whatever number the code names; `kill(-1)` reaches the box only |
| Asking systemd to start or stop something | `--tmpfs /run`: no socket of the user's or the system's manager is there |
| The files of the control groups (`cgroup.kill`) | `--ro-bind / /`: everything is read-only, `/sys` too |
| Other worktrees, the primary checkout, the queue of heavy runs, the records | read-only for the same reason; only a copy of the repository made for this, with a git directory of its own, is writable, and a new `/tmp` |
| Services on this machine and the network | `--unshare-net` |
| A box that outlives its caller | `--die-with-parent`; when the first process of a process namespace ends, the kernel ends all others in it |

A worktree of the repository is not enough: its git directory belongs to the primary checkout. So it is a clone in a folder of its own, not `tsl-O3-left-mut`.

**What must hold before the first mutant.** A separate check, with no mutant in place, run in the same box. It stops everything unless each line holds:
1. A `sleep` started outside is not in `/proc` of the box, and a question for its number (signal 0, which ends nothing) says that there is no such process. The number is above every number in the box.
2. `/proc` of the box lists only the processes of the box.
3. `systemctl --user` and `systemd-run --user` find no manager.
4. Opening `cgroup.kill` of the test's own group outside for writing fails, and so does a new file in the home folder, in the primary checkout and in the slot directory.
5. The tests without a mutant are green in the box.
6. After the box has ended, the outside `sleep` is still alive.

The runner starts only from the command that made this check, with the same words for `bwrap`, so that nobody can check one box and use another. The outside `sleep` stays through the whole run and is asked again after each mutant; when it is gone, the run stops.

**What such a run cannot judge.** The rows that need systemd (a real scope, its weight, a death of memory in it) find none in the box and are skipped, so a mutant in that code would survive for this reason. Those mutants stay out of the list and are named as not judged; for them a second reader looks at the rows instead. If a test needs more than this box gives, it is left out and named: the box is not opened for it.

**Not known yet:** whether the tracer (`ptrace`), `leftovers.test.ts` and the building of the tracer work in the box. Line 5 answers that before any mutant.

**What the user decides:** (a) no hand mutants for T-P6-447 and T-P6-452, and the criterion says so; (b) the box and its check only, and its result is shown before any mutant; (c) the box, its check, and then the mutants in it.

### 2026-12-28T14:53Z · obj-O3-375 · review
- **NEVER OUTSIDE THE CLOSED BOX, by anybody, also not later:** a mutant that drops or weakens the test "is this process mine?" in `end_all` of `scripts/lib/test-record-trace.c` (`TracerPid`), or the mark in `marked` of `scripts/lib/leftovers.mjs`. It would end every process of this user that it can see. The box is the one of the coordinator's order of 2026-12-28, with a process list of its own; no other place is safe, not a worktree of its own either.
- **Stays open:** the time limit and the processes left in `measureInView` (`scripts/lib/declared-inputs.mjs`). Its rows start `bwrap`, which the box does not allow, so no mutant can judge them there. The same rule in `runAlone` can be judged.
- No mutant of this task has run. They wait for the owner's answer about the closed box.

### 2026-12-28T18:53Z · obj-O3-375 · claimed → claimed, corrected after the review of a16a6959638695214
- **Wrong above:** "Stays open: the time limit and the processes left in `measureInView`". Both are there: it gives `limitMs` to `runAlone`, which looks for what is left. Only a row that shows it was missing.
- The review found one fault there: the run without the other files (`gone`) lost its reason, and its red was put on the declared list. Repaired in e6d510dde (branch `tsl/T-P6-452-on-479`), with a row for a process that is left alive only in that run. `tests/declared-inputs.test.ts` 26/26. There is no row for the time limit in `measureInView`.
- The row was not seen red without the repair: that would be a hand mutant, and none runs before the owner has answered.

### 2026-12-29T03:40Z · obj-O3-375 · claimed → claimed, on T-P6-510, the code approved up to one commit
- Head 7cb7ada1b, branch `tsl/T-P6-452-on-479`, on 214d8c628 (T-P6-510, which lands first). The reviewer a16a6959638695214 has approved the code at 93b9aea1d, before this rebase. New since then: `killTree` knows the scopes `tsl-low-…` of T-P6-447 too, with a row.
- Since T-P6-564 vitest's workers are processes. Three things follow: the mark goes to the tests by `provide`, so that a worker that ends slowly is not taken for what a test left; a run alone does not wait for the output of a worker that has ended, since a program left alive can hold it (before, such a file met the limit of 30 minutes and was not named for its process); a run that is stopped under the tracer is red and does not throw.
- **What can be missing:** lines that a worker writes just before its end, when `test-record-run.mjs` does not read them within 1 s. They are text of the log only.
- **Not found:** a process that a test starts with an environment made by hand has no mark. Without the tracer it is not named; if it holds the output of the run, only the limit ends the wait.
- The gate knows `leftovers-setup.mjs` as a second file that every test loads.
- Tests, low weight. On 7cb7ada1b: types; memory-scope 67, leftovers 4, heavy-queue 44, heavy-guards 67, test-record 190. By the reviewer on 93b9aea1d: test-reuse and declared-inputs, and on 9daa95c40 gate-table and run-check-known-failures. On b3ddcf5ac: vitest-projects, suite-record, gate, test-reuse-modules.
- **Red on this head:** `tests/blocking-calls-guard.test.ts`, for a line of T-P6-510 (memory-scope.test.ts, a call without a limit). Its author is told.
- **Not run:** a whole suite, a gate, and any hand mutant. The hand mutants wait for the user's answer; no `done` before it.

### 2026-12-29T04:00Z · obj-O3-375 · claimed → claimed, approved; only the hand mutants are open
- Head b7b93213d, on 9ed510cfd (T-P6-510). The range-diff to 7cb7ada1b shows only "=". blocking-calls-guard and memory-scope are green on it, 105 of 105, so the red named above is gone.
- a16a6959638695214 approved the code at 7cb7ada1b, and for this head on the condition that both of these hold. He judged the commit about `tsl-low-…` in `killTree` by reading only; nothing was planted there.
- Merges without a conflict with main and with the stacks of the gates A and B as they are now (463eeee23 or later, tsl/O7-B5).
- Open: the user's answer about the hand mutants. No `done` before it.

### 2026-12-29T22:25Z · obj-O3-375 · claimed → claimed, hand mutants: what is allowed, and which do not run
- The coordinator passed on the user's answer of 2026-12-29, about 18:35: "yes, run the deliberate mistakes". I have it through the coordinator only. Limits: T-P6-447, 452 and 477 only inside the closed box of the entry of 2026-12-28T09:45Z, first its six lines without a mutant; one mutant at a time, low weight, never in a quiet window; it gives way to a landing. A refused call is not done another way.
- **Not run, waiting for the user's own yes** (coordinator, 2026-12-29: the first yes is not stretched to them). They came with the repair 1f463cb16 (a process in the middle of its start is seen):
  - a starting process is not waited for: would show that a row notices when a look that meets one says "none left" at once;
  - the second look, between the environment and the command, is left out: would show that a row notices a process that starts between the two;
  - the wait has no end: would show that a row notices when a process that never gets through its start holds the run for ever.
- **Not run, and never:** the two of the note at the top. Each has a row that watches its rule: "what is ended is what the tracer traces, and no process beside it" (`tests/test-record.test.ts`, never seen red), and the first row of `tests/leftovers.test.ts` (a process with another mark lives on).
- After the 5 s of that wait 1f463cb16 answered "none left", which nobody knew. fbed9bdf3 names the process as not known, does not end it, and the run is red.

### 2026-12-30T01:17Z · obj-O3 (a091-successor-2) · claimed → review
- **Allowed by the user** on 2026-12-29 at about 18:35 ("yes, run the deliberate mistakes"), passed on by the coordinator; I have it only through the coordinator. Limits: inside the closed box written in T-P6-452 and nowhere else, its six lines first and without a mutant, one mutant at a time, low weight, never in a quiet window, no other way round a refused call.
- **The box without a mutant:** all six lines hold on 422fbbcef, 675 tests green, 14 skipped in 13 files (13 rows of `memory-scope.test.ts` that need systemd, one of `test-reuse.test.ts`). No mutant has a skipped row as its only judge.
- **Hand mutants, 46:** 21 caught on 25f8af85b. The other 25 ran on 422fbbcef: 15 caught, 8 lived, 2 without an answer (their row met its own time limit, which counts for nothing). In all 8 the code was right and a row was missing, or nothing depended on it:
  - `second-look` (the loop in `endMarked` that looks again after something was ended; not the forbidden one of nearly the same name): row in `leftovers.test.ts`.
  - `spent-runs-again` (a run that left a process alive is made again, and is green if the second leaves none): row in `test-record.test.ts`.
  - `mark-in-the-key`, `ended-run-gets-grace`, `tracer-counts-the-dead`: rows in `test-record.test.ts`.
  - `longest-is-not-asked`, `longest-of-a-red-run`: one row in `shadow-extractions.test.ts`, which already stands between the reuse and `measureFile`.
  - `modules-of-a-spent-run` changes nothing: a run that left something ends with 124 and a late one with 128, so `ended` is never 0 then. Judged by reading, by me and a16a6959638695214; the condition is taken out of `shared-modules.mjs`.
  - Without an answer: `worker-output-held`, `tracer-waits-for-all`. The four rows "a process that a green test leaves alive" give the run a limit of 60 s now, so that its end says what was wrong.
  - Second round, the 9 that were left to show, in the box on 422fbbcef with the new rows: 9 of 9 caught, each by the row written for it, by an assertion; green before and after without a mutant, line 6 held (2026-12-30, 01:17Z).
- **Not run, the user's yes does not cover them,** and the task does not wait for them (coordinator): a starting process is not waited for; the second look between environment and command left out; the wait has no end. Rows watch the rules: those of 1f463cb16 and fbed9bdf3 in `tests/leftovers.test.ts`.
- **Not run, and never outside the box:** `TracerPid` in `end_all` and the mark in `marked`. The row "what is ended is what the tracer traces, and no process beside it" watches the first; it was never seen red, because only that mutant would make it so. The first row of `tests/leftovers.test.ts` watches the second.
- Stands on `tsl/O3-stack-next` (on 00295a3c6, the stack of T-P6-574 and others) with T-P6-638, T-P6-447, T-P6-452 and T-P6-662, which land together, since each ends the kept results. a16a6959638695214 read the whole range-diff.
- The rebase joined this with T-P6-603 and T-P6-638: a red answer carries the output (603), what the run read (638) and what it spent (452). **A remembered "red alone" counts as `keyless` in `check-gate-readers.mjs`, and that is right:** it names what it read. The entry in T-P6-603 that `unmeasured` excuses such a record is out of date.
- Two rows of `test-reuse.test.ts` and one of `declared-inputs.test.ts` expected the older text of a red run; the text has the place of the output now (T-P6-603). The rows ask for it.
- Acceptance, on 0292f8372 (the rebased stack): the 65 test files that the stack changes or that name its scripts, 3,076 rows, all green. After it only PROTOCOL §9.2, `test-record.test.ts` and this entry changed: `check-plan` 270 green, and `test-record`, `test-reuse` and `blocking-calls-guard` whole on 49e865276, 364 green. Static steps green on 4880a81ec, and again on the last head before this entry. An earlier run, on 76012401c, had 6 red of 3,061: three rows expected the older text of a red run, one command had no limit (all four repaired), and two rows of `noted-extractions.test.ts` were red on main until T-P6-667 ("asked again give the same answer…" and "hold a program that a test wrote…"). 81dee484e was committed while the last files of that run still ran; the run on the rebased head has none of this.
- Whole suites: none judges this change; it is tools, tests and text.
- Not run: `pnpm check`, a gate.

### 2026-12-30T01:31Z · obj-O1-rev-262 · review → done (head bd0a9ffaa, tsl/O3-final)
- **Read**: the whole change, over its rounds; the last three commits with rows (f1385f3e4, 8b22ea7ea, 49e865276) and the log of the second round in the box.
- **Mutants**: the author's, 46 in the closed box: 45 caught, and one changed nothing, whose condition is taken out. I ran none, in the box or outside. The five that the entry above names as not run are judged by reading; the row for `TracerPid` was never seen red.
- **Checks by me on bd0a9ffaa**: `source-readers`, `static-steps`, `guards` green. `source-rows` green on 26b4f5cfe; the only code since then is one line of `tests/test-reuse.test.ts` and, below the stack, the repair of T-P6-668. On 26b4f5cfe `source-readers` was red on `test-tree-purity.test.ts`, by the text of a row of T-P6-638; bd0a9ffaa repairs that row and leaves the tripwire as it is.
- **The move** from 00295a3c6 to ef7421caf: 43 commits, all "=" in the range-diff. The files that both sides changed (`gate.mjs`, `gate-rules.mjs`, `test-reuse.mjs`, `vitest.config.ts`) read together with T-P6-668: nothing meets.
- **Not run by me**: the test files of the stack, which the author ran. Whole suites: in the gate; none of them judges this change.
- Lands together with T-P6-638, T-P6-447, T-P6-452, T-P6-662 and T-P6-670, since each ends the kept results.

### 2026-12-30T12:13Z · landing-2 · done → done, one test repaired after the first gate

- The first gate of the stack was red on `tests/last-words.test.ts` (T-P6-532): a row leaves `sleep 20` behind on purpose, and this task makes that red. The rule stays; the row now ends the group of its shell (cd5ee317d). Read by a92d7a85af4dcdf1b, who had written the stack.
- The stack lands together with T-P6-689 and T-P6-691, which move the row of `tests/noted-extractions.test.ts` that `gate-readers` was red on.
