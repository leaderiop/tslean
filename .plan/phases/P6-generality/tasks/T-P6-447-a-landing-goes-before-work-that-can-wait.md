---
id: T-P6-447
title: "Work that can wait holds back a landing: suites outside the queue and without --train run at a low priority, and the queue counts their processor time as free for a landing"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-27T22:52Z
size: M
priority: normal
depends_on: [T-P6-444]
human_gate: null
touches:
  - "scripts/heavy.mjs"
  - "scripts/run-check.mjs"
  - "scripts/gate.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/lib/stand-back.mjs"
  - "scripts/check-gate-readers.mjs"
  - "scripts/hand-mutants.mjs"
  - "tests/hand-mutants-file.test.ts"
  - "tests/support/hand-mutants-repository.ts"
  - ".plan/PROTOCOL.md"
  - "vitest.config.ts"
  - "scripts/check-steps/README.md"
  - "tests/heavy-queue.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/check-slots.test.ts"
  - "tests/memory-scope.test.ts"
  - "tests/gate.test.ts"
  - "tests/suite-record.test.ts"
  - "tests/run-check-known-failures.test.ts"
  - "tests/vitest-projects.test.ts"
  - "tests/test-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-447 — A landing takes the processor from work that can wait

> **Filed 2026-12-27T22:52Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A run that a landing waits for starts at once when what fills the processor is our own work that can wait.

## Why
Measured by the coordinator on 2026-12-27 at 23:52: the two suites of the joint gate were first in the queue and could not start, because 8 % of the processor was idle and the guard asks for 25 %. About 12 of our 18 busy processors went to targeted runs outside the queue, 4 of them to tests that a gate repeats anyway.

Found on 2026-12-28: processor time is shared between the scopes of systemd first, and `nice` counts only inside one. Two busy processes on one core for 8 s: in the same scope nice 19 got 1.71 s beside 7.81, in two scopes 3.98 beside 3.97; with `CPUWeight=5` on its scope 0.96 beside 7.49. Since T-P6-444 each run of the queue has a scope of its own, so:
- `nice` before `heavy.mjs` has no effect on how that run stands to the others any more;
- the guard counts the time of niced runs of the queue as idle, and it is not free;
- all work outside the queue is one group, and gets together as much as one run of the queue.

## Read first
- The parts "Guard" and "Limits" of `scripts/check-steps/README.md`; T-P6-433; T-P6-444, whose scopes this uses.

## Instructions
1. Measure first: how much of the processor goes to runs of a landing, to our other runs in the queue, to our runs outside it, and to others.
2. Suites without `--train` and runs outside the queue get a low priority: a low `CPUWeight` of their scope where there is one, since `nice` does not count between scopes, and nice 19 elsewhere. Runs of a landing keep the normal one. Say what still starts outside without it.
3. For a run of a landing the guard counts the processor time of our own low-priority runs as free. The limits on memory stay as they are. Today the guard counts all niced work as idle for every run: with this change a run that can wait must not start on top of others that can wait.
4. A test with a time limit must not be red only because its run has a low priority. Compare the time of each test file in both ways under load, and say how that is judged.
5. Single steps of a gate (`run-check.mjs --step`) take slots without a kind, which the queue does not count. Give them a label with the step and the gate, and a place that fits what they use: one took 10.6 GiB on 2026-12-27.
6. A gate that is stopped takes its stress part with it. A waiting run whose worktree has moved to another head says so.
7. Added 2026-12-29 on the coordinator's order: `heavy.mjs --train` is refused, with a clear sentence, when it was not started by `gate.mjs`, `gate-together.mjs` or the watcher of `main`. On that day two runs of hand mutants and one of `compare-outputs`, each of a task worktree, were started with it and held two of three slots while a landing waited with four suites. Which scripts pass it on by themselves: `queued` in `scripts/lib/gate-rules.mjs`, for the gate, and `measure` in `scripts/check-gate-readers.mjs`; `compare-outputs`, `record-tsir`, `verify` and the watcher do not.
8. Added 2026-12-29 on the coordinator's order: `hand-mutants.mjs` asks between two runs whether a landing waits. Then it puts the file back, writes the answers and the rest of the list, and ends with an exit code of its own. A later run goes on from that file, and takes its green runs as long as the tree is the same. Found by ae7abec53ee039d37: a run of 24 mutants had held a place in the queue for 814 s while place 1 waited.

## Acceptance criteria
- [ ] The measurement of 1, and the wait of runs of a landing before and after
- [x] Rows for 2, 3, 5 and 6; hand mutants
- [x] A row for each side of 7: a gate may, a task worktree may not
- [x] Rows for 8: the parts together say what one run says; nothing of an earlier part counts on another tree; a kill whose tests were not green since still needs that
- [x] No test file red from priority alone in the comparison of 4 (both weights were compared for eight files only; the rest rests on the run of all files at weight 5)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T03:12Z · obj-O3-375 · claimed → review
- Did: a suite without `--train`, a single step outside a gate and every plain `vitest run` outside the queue has a scope with `CPUWeight=5` (`scripts/lib/memory-scope.mjs`, `scripts/lib/stand-back.mjs`). For a landing and a full check the guard counts the time of those scopes as free; niced time is free for nobody any more. The first run of each sort starts without looking at the processor.
- Did, after a run of this task with weight 5 had held the fourth place for an hour while a landing waited: a run that stands back holds no place that the others wait for, live or waiting, and its start gives them no pause (`mayStart` in `scripts/lib/check-slots.mjs`). Its memory counts.
- Did: single steps are labelled with the step and the gate; a gate that is ended takes its stress part with it; a run whose worktree moved while it waited says so.
- Before: from 01:10 to 02:16 on 2026-12-28, while a landing waited, 3 % of the processor was idle; 27 % of the time used went to our runs outside the queue, 5 % to the landings.
- After, as far as it can be seen before this is on `main`: from 03:51 on, with the other agents' runs at weight 5 by hand, a landing waited in 40 samples. The old guard would have let it start in none of them, the new one in 85 % (idle 1 %, runs at weight 5 30 % of the machine). This is the rule applied to measured numbers, not a landing that started so.
- Time limits at weight 5: eight test files at the same time with weight 5, 20 and 99 on a machine with 2 % idle took 257, 221 and 185 s; no test met its limit. 278 more files ran green at weight 5 for T-P6-452 in 64 minutes, on a machine with 1 to 3 % idle.
- It still ends: after 30 minutes such a run starts beside landings (rows "after a time it starts beside landings that follow one another for hours"), and the 278 files show that weight 5 gets on beside a full machine. No run has yet been watched beside hours of landings with this script.
- Acceptance: 11 test files, 691 tests, green, on the tree of 9b77623c1.
- Probes: the row for the stress part of an ended gate was red without the repair. No other hand mutants: the permission check denied a command with hand mutants for T-P6-452, and the owner has not answered yet.
- One row of `tests/run-check-known-failures.test.ts`, outside those eleven files, was red from the new rule: a step waited behind a holder of the other sort. Its holder now stands back too; the file is green.
- Flakes: none.
- Deviations: 1. Instruction 5 asks for a place that fits what a step uses: a step has a scope with a memory limit (T-P6-444) and a label, but the queue does not ask for free memory before it starts. 2. Runs that stand back can be live beside four others, so more than four runs can be live; memory and the weight bound them, not the count. 3. Nothing stands back without systemd.
- Open: how long a landing takes and waits, to be read from the first landings after the merge. Until every worktree has this script, a `heavy.mjs` from before it queues by its own rule.
- Next: lands together with T-P6-452, which is stacked on it, just before the daily run of 2026-12-29: both end all records once.

### 2026-12-28T03:40Z · obj-O3-375 · review → review
- **Open criterion:** "Rows for 2, 3, 5 and 6; hand mutants": the rows are there, the hand mutants are not. The criterion stays as it is.
- Why: the permission check denied the one command that would have run them (for T-P6-452, as a destructive or unwanted action). The coordinator asks the user. Until the user answers, nobody runs hand mutants for T-P6-447 or T-P6-452, in no other way either, and neither task is done.
- Reviewer: a16a6959638695214, for all the rest.

### 2026-12-28T04:05Z · obj-O1-rev-262 · review
- Result: approved up to 0071af5b0, except for what I repaired; that part needs a reader who is not me.
- Checked: the old queue of `main` and this one in one private folder, 25 rounds of 24 runs at five shares of old copies: every run ended, never two full checks at once, never more than four that hold a place, no place left behind. That was the order and the places, without the guards. Rows of the tests and reading for the rest.
- Repaired, rows first and seen red:
  1. The guard took any scope named `tsl-low-…` for low, also one at weight 100, and overlooked one with `CPUWeight=5` made by hand. It reads the weight now (`lowTimes`).
  2. A plain `vitest run` left the scope that somebody had started it in, and with it a limit on its memory. It stays there now, at the normal weight (`stepAside`).
  3. The row "a busy processor lets a landing start" waited for the free memory of the real machine, and was red with 9.7 GiB available. It reads no memory now.
- Open: 1. Where `systemd-run` fails or takes over 10 s, a suite has a low slot and the normal weight, and holds no place; `heavy:` prints `no scope of systemd here`. 2. A program that a run starts with `systemd-run` itself gets weight 100. 3. No hand mutants, by anybody: the permission check denied them and the owner has not answered. So nobody has shown that the rows notice each of the conditions of `mayStart`, `stepAside` and `belowGate`; only the four rows of my repairs were seen red.

### 2026-12-28T04:05Z · obj-O3-375 · review
- Read and approved: the repairs of obj-O1-rev-262 (62a3f3871..f645bb029): `lowTimes` by the weight, `stepAside` that keeps a memory limit, and the row that reads no memory of the machine.
- Run on that code with the two notes on top (d731e439b): 6 test files, 358 tests, green.
- Still open before the merge: the hand mutants (the owner's answer).

### 2026-12-28T05:42Z · obj-O3-375 · review
- Instruction 4: every test file has now run once at weight 5, on a machine that was mostly full (T-P6-452). Three rows met their limit of 30 s: "prove: a complete list…" in `tests/test-record.test.ts`, and two in `tests/vitest-projects.test.ts`.
- Judged so: the limit stays, and the row gets cheaper. A limit in processor time is not possible per row, because the files of a run share one process.
  1. "prove" was two measurements in one row, and is two rows now, with the same expectations: 3.5 and 4.1 s at weight 5. The second measures only the file that it proves.
  2. The rows of `vitest-projects` compared each file with each plain name of a list, and read the same files again and again: about 20 s each, also at the normal weight. Plain names are looked up now, and each file is read once: no row above 10 s. The old and the new way gave the same 7,784 answers for 973 files.
- Both files together: 184 tests green at weight 5.
- Not shown: the time of every file at both weights. That comparison was made for eight files only. The times in the records were taken under other loads, and say nothing about the weight. So the third criterion is left open for the reviewer to judge.

### 2026-12-28T05:58Z · obj-O3-375 · review
- obj-O1-rev-262 (a16a6959638695214) read and approved 2805702e8 and f4627789e, without running the tests again, and judged the third criterion met, as written there.
- Still open before the merge: the hand mutants (the owner's answer).

### 2026-12-28T14:53Z · obj-O3-375 · review
- On the coordinator's order: whether a run may stand back (`mayStepAside`) and whether a gate waits for it (`belowGate`) are decided from facts that a row can give them; the call to systemd is apart. The rule is the same as before.
- Rows: each condition of both functions; what `systemd-run` and `busctl` are asked for by `scoped`, `enterScope`, `stepAside`, `heavy.mjs` and a single step of `run-check.mjs`, by stand-ins that write it down; that `stand-back.mjs` does nothing on GitHub. They need no systemd. Until now these conditions were asked only by rows with a real scope.
- `tests/memory-scope.test.ts`: 40 of 40, with real scopes too. The other test files were not run again: nothing else they load has changed.
- **Not shown by a mutant, and stays so:** that systemd does what it is asked for. The green rows with a real scope say it.
- **No mutant has run,** also none of these new conditions. They wait for the owner's answer about the closed box.
- Needs a new review: this commit.

### 2026-12-28T14:56Z · obj-O3-375 · review
- obj-O1-rev-262 (a16a6959638695214) read and approved a4d323345: the rule is the one of ccf2531a1, with one difference that the kernel never causes (a `cpu.weight` that is no number means "stay" now). Run by the reviewer: `tests/memory-scope.test.ts`, 40 of 40; no other test file, no mutant.
- Still open before the merge: the rebase on main after T-P6-493, with its range-diff, and then the hand mutants (the owner's answer).

### 2026-12-28T18:53Z · obj-O3-375 · claimed → claimed, two points of the review of a16a6959638695214
- A scope that begins or ends inside the window of the measurement counts as busy (row "a group that is in one reading only"). This can only delay a start.
- `ownStress` is there so that a gate that is ended by a signal takes its stress part with it (row in `tests/gate.test.ts`). That the stress part does not stand back comes from `belowGate`, not from `ownStress`.
- Branch `tsl/T-P6-452-on-479`, together with T-P6-452. It is rebased once more when T-P6-479 is final.

### 2026-12-30T01:17Z · obj-O3 (a091-successor-2) · claimed → review
- **Allowed by the user** on 2026-12-29 at about 18:35 ("yes, run the deliberate mistakes"), passed on by the coordinator; I have it only through the coordinator. Limits: inside the closed box written in T-P6-452 and nowhere else, its six lines first and without a mutant, one mutant at a time, low weight, never in a quiet window, no other way round a refused call.
- **The box without a mutant:** all six lines hold on 422fbbcef, 675 tests green, 14 skipped in 13 files (13 rows of `memory-scope.test.ts` that need systemd, one of `test-reuse.test.ts`). No mutant has a skipped row as its only judge.
- **Hand mutants:** 12 of 12 caught, on 8688504. Since then T-P6-662 has changed `heavy.mjs` and `check-slots.mjs`, and the mutants did not run again on that.
- Stands on `tsl/O3-stack-next` (on 00295a3c6, the stack of T-P6-574 and others) with T-P6-638, T-P6-447, T-P6-452 and T-P6-662, which land together, since each ends the kept results. a16a6959638695214 read the whole range-diff.
- Acceptance, on 0292f8372 (the rebased stack): the 65 test files that the stack changes or that name its scripts, 3,076 rows, all green. After it only PROTOCOL §9.2, `test-record.test.ts` and this entry changed: `check-plan` 270 green, and `test-record`, `test-reuse` and `blocking-calls-guard` whole on 49e865276, 364 green. Static steps green on 4880a81ec, and again on the last head before this entry. An earlier run, on 76012401c, had 6 red of 3,061: three rows expected the older text of a red run, one command had no limit (all four repaired), and two rows of `noted-extractions.test.ts` were red on main until T-P6-667 ("asked again give the same answer…" and "hold a program that a test wrote…"). 81dee484e was committed while the last files of that run still ran; the run on the rebased head has none of this.
- Whole suites: none judges this change; it is tools, tests and text.
- Not run: `pnpm check`, a gate.
- Open: how long a landing waits, to be read from the first landings after the merge.

### 2026-12-30T01:31Z · obj-O1-rev-262 · review → done (head bd0a9ffaa, tsl/O3-final)
- **Read**: the whole change, over its rounds, and the entry above.
- **Mutants**: the author's, 12 of 12 caught in the closed box, before T-P6-662 changed `heavy.mjs` and `check-slots.mjs`; not run again since. I ran none.
- **Open, and no reason to wait**: how long a landing waits before and after. That can be read only from landings that have this change.
- **Checks by me on bd0a9ffaa**: `source-readers`, `static-steps`, `guards` green. `source-rows` green on 26b4f5cfe; the only code since then is one line of `tests/test-reuse.test.ts` and, below the stack, the repair of T-P6-668. On 26b4f5cfe `source-readers` was red on `test-tree-purity.test.ts`, by the text of a row of T-P6-638; bd0a9ffaa repairs that row and leaves the tripwire as it is.
- **The move** from 00295a3c6 to ef7421caf: 43 commits, all "=" in the range-diff. The files that both sides changed (`gate.mjs`, `gate-rules.mjs`, `test-reuse.mjs`, `vitest.config.ts`) read together with T-P6-668: nothing meets.
- **Not run by me**: the test files of the stack, which the author ran. Whole suites: in the gate; none of them judges this change.
- Lands together with T-P6-638, T-P6-447, T-P6-452, T-P6-662 and T-P6-670, since each ends the kept results.
