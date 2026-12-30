---
id: T-P6-452
title: "A test file that leaves a process alive holds its traced run for ever, and nothing names it: the run ends what is left, is red, and names the file and each process"
phase: P6
lane: process
status: claimed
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
- [ ] Rows for 1 to 5; hand mutants
- [ ] Hand mutants of `packages/front/test/support/kept-checker.ts` as T-P6-477 changed it (owed by that task, which lands without them; like those above they wait for the owner's answer, and nobody runs them before)
  - Run on 2026-12-28 in the closed box, as the user allowed for these 18 alone: 10 caught, 8 not (k1, k6, k8, k9, k12, k16, k17, k18). Six of the eight have a row now and are red with it, again in the box (3b1f15324). The line of k1 is covered by those beside it and is taken out there.
  - **k8 open:** by reading red in `packages/front/test/extract-cache.test.ts` ("no program is opened in the kept checker"), not run. The user is asked.
- [ ] The measured time that good runs need after the end of the runner
- [ ] Which test files of today leave a process, and what was done about each
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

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
