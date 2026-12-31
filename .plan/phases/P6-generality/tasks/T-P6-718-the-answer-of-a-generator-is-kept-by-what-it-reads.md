---
id: T-P6-718
title: "The gate keeps the answer of a generator by the content of what it reads"
phase: P6
lane: process
status: done
owner: obj-O7
claimed_at: 2026-12-30T19:27Z
size: S
priority: normal
depends_on: ["T-P6-738"]
human_gate: null
touches:
  - "scripts/gate-together.mjs"
  - "scripts/run-generators.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/gate.mjs"
  - "scripts/lib/made-record.mjs"
  - "tests/made-record.test.ts"
  - "tests/kept-results.test.ts"
  - "tests/test-record.test.ts"
  - ".github/workflows/check.yml"
  - ".harness/03-spec-validation/README.md"
  - "scripts/make-recorded.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/declared-inputs.test.ts"
  - "tests/support/gate-world.ts"
  - "vitest.config.ts"
  - "tests/gate-together-made.test.ts"
  - "tests/gate-together.test.ts"
  - "tests/run-generators.test.ts"
  - "tests/gate-table.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-718 — The answer of a generator is kept by the content of what it reads

> **Filed 2026-12-30T18:06Z under PROTOCOL §16** (O3) by landing-2, on the coordinator's order.

## Goal
A generator that was asked about a layer once is not asked again while nothing that it reads has changed: not at a second start of the gate, and not after a run ahead.

## Why
On 2026-12-30 the round of nine tasks (T-P6-597 to T-P6-709) was refused at 18:53 for four recordings that stood one layer too high. Before the next start the generators ran outside the gate for two layers, T-P6-311 (236 s) and T-P6-556 (459 s, of which 236 s in the queue). The gate that began at 19:04 could use none of it.

## What is there (T-P6-509)
`scripts/gate-together.mjs` keeps the answers of the makers in `makers.kept`, and says "not run, it has been asked on the same tree". Three things limit it:
1. An answer holds only for a tree that differs in the plan alone. A changed test or document asks every generator of the layer again.
2. The file is in the git directory of one worktree. The other landing place and a second worktree do not see it.
3. `scripts/run-generators.mjs` neither writes answers nor reads them.

## Scope
1. The key of an answer is the content of what the generator reads, with what the key has now: the command, Node, the installed packages, our variables.
2. `run-generators.mjs` and the gate use the same answers, in every worktree of the repository.
3. An answer holds the files that the generator wrote, so that they can be put back.

4. The checks that need only records and tables, `gate-readers` first, are asked before the generators. On 2026-12-30 it was red at 19:15, after eight minutes of generators, for a row that was missing from the start.

## What applies
- **A wrong answer is a false green.** `reads` in `MAKERS` was written to choose generators, and nobody has shown that it is complete; the row of `docs/unsupported-features.md` has none. Before it becomes a key, it is held against what each generator really opens, its own scripts and imports too. Where that cannot be shown, the key stays the whole tree.
- A generator that failed leaves no answer, and neither does one whose inputs changed while it ran.
- Two processes can write at once: no answer is lost or half written.
- No check of the gate is left out because of an answer. Only the generator is.

## Acceptance criteria
- [x] A row: a layer that `run-generators.mjs` has been through, in another worktree, runs no generator in the gate.
- [x] A row: a change of a file that the generator does not read keeps the answer; a change of one that it reads, of its script or of an import of it ends it.
- [x] A row that is red when a generator opens a file that its key does not have.
- [x] A row: a failed run and a run with inputs that changed on the way leave no answer.
- [x] A row: a test that no row of the tables runs turns the gate red before a generator has begun.
- [x] The time of the generators at a second start of one real round, before and after, in the log.

## Log

### 2026-12-30T21:00Z · obj-O7 · claimed → review
**What it does**
- `scripts/lib/made-record.mjs` keeps one answer for a generator: it moved nothing. The key is what a run of it really looked at, by the tracer of the test records, with every file and folder that `writes` names, Node, Lean, the installed packages and the environment. `gate-together.mjs` and `run-generators.mjs` ask and write the same answers, in every worktree. When all generators asked for are known, `run-generators.mjs` takes no place in the queue.
- No answer is kept after a red run (it also ends the older ones), when any file moved, when an input changed during the run, or when the run can have no key. A wrong bookkeeping never changes the exit code of a generator.
- `reads` of `MAKERS` is no part of the key. Held against the trace it is not complete: the goldens read 143 files of `packages/translate/src` that it does not name, and `record-tsir` reads 231 test files.
- `gate-together.mjs` asks the `early` checks (`gate-readers`) before the first generator and stops there when one is red. Not with `--go-on`, where the layers are placed one by one.

**Differs from the scope, on the coordinator's order of 2026-12-30**
- Scope 3 is not done: an answer that holds the written files is not kept; a generator that moved a file is asked again. The older answers for the same tree in the same worktree (`makers.kept`) stay, and they do hold them.

**Always asked again**: the digest (it reads the load of the machine and the network state) and the tests of tsir (they list processes). They have no key by the rules of the test records.

**Measured, at low weight beside other runs**
- `run-generators.mjs` for the changes since 97f1409da~1: four generators, 384 s (349 s of it `record-tsir --all`). Again in the same worktree: 2 s. In another worktree with one more file that nobody reads: 4 s.
- With these real answers, one line added and taken back: `packages/front/src/extract.ts` ends all four; `packages/translate/src/program.ts` all but `record-tsir`; `packages/cli/test/cast-assumption-report.test.ts` and `scripts/record-tsir.mjs` only `record-tsir`; `docs/unsupported-features.md` only its generator; `.plan/TRACKER.md` none.
- Before, from the logs: the start of 19:19:27 on 2026-12-30 took 10 min 52 s to its first check, with five runs of `record-tsir --all` (522 s, 45 min of processor time) whose content had all been asked at 19:04. The run ahead of round 3 at 21:20:46 had three of them, 271 s.
- The generators of round 3 over its five layers, and all of it once more (digest and tests of tsir left out): 1,400 s the first time, when 19 of 22 questions were run; 50 s the second time, when none was. At low weight, on a full machine.

**Mistakes made on purpose**, twelve, each red at its own row: the written files or folders not in the key; a file that another process read left out; an answer kept though files moved, though an input changed, though it cannot have a key; an older answer left after a red run; the row of the table not in the name; the gate or `run-generators` asks no answer; the gate writes none; the records not asked first.

**Run, green:** static-steps and source-readers of the gate; types of the tests; the four changed test files with their records (91 rows); `check-gate-readers` over all 1,224 records; `affected-tests.mjs --run` (exception (a), 35 files). **Not run:** 25 test files that reach a changed script only through another one, a whole `gate-together` with real branches, the full check.

**For the landing:** `test-record.mjs` exports one more function, and its text is in the key of each test record, so all of them end once. T-P6-720 does the same and T-P6-717 ends them too: they belong in one round.

Two comments that said "task files alone" are corrected for T-P6-724, on the coordinator's word.

### 2026-12-31T00:58Z · obj-O7 · review → review
**After the review of 8f5e13079 (obj-O1-rev-430)**
- **Point 1, repaired.** `readLog` also returns the paths that the run wrote. When one of them is not in the row of the table, nothing is kept: also with the same content, when git ignores it, and when the run removed it again. `.lake` and installed packages are left out. There is a row for each. All eight real generators still keep their answers.
- **Point 2, the cost of a recorded run.** `record-tsir --all` twice in one slot of the queue, right after each other, same weight, at f78e05f1f (load about 60; not measured again on the head):

| | wall | processor (user and system) |
|---|---|---|
| recorded | 194.46 s | 484.8 s |
| plain | 168.85 s | 440.1 s |
| ratio | 1.15 | 1.10 |

  One pair, so a few percent are uncertain. With a cost ratio r, keeping answers is a gain on the whole when more than (r - 1) / r of the questions are answered from a kept one: 13 % by wall time, 9 % by processor time. The earlier times (427 s plain, then 357 s recorded) were under changing load and measure nothing.
- **Point 3.** The header says that the day is in no key. Old answers are still not removed; that is open.
- **The packages in the key.** The same inputs with another lock file make the command run again; a row holds it. `make` installs the packages before it asks.
- **What this does not save.** `verify`, the digest, never gets a key. `record-tsir` reads the test files and the lists of requests, so a layer that repairs a test under `packages/translate/test` makes it run on that layer.
- **The declared lists.** `scripts/required-tools.mjs` starts `scripts/same-installation.mjs` since T-P6-729, and the declared lists did not name it. T-P6-733 (on main) puts it into `TOOLS`, which all of them take; the same line of this branch is dropped. Of the files with a declared list only `tests/test-reuse-commands.test.ts` had lost its record; the others stayed green alone.

- **Records that one run drops while another one writes them**, found in the look at the other locks for T-P6-750. The records are in one folder for all worktrees. `dropRecord` removed a folder where it stood: in a loop it ended with ENOTEMPTY 601 times, and `writeRecord` ended with ENOENT 1,266 times of 3,000. Now the folder gets another name in one step and is removed there, and a write that finds no folder makes it again.
  1. *Nothing that lands in the moved folder is a record:* the readers go by the name of the test file, and nothing reads under `dropped-…`.
  2. *No record from before a drop counts again, also when its writer tries again:* the drop puts a mark on the file first (`marks.mjs`), and `isUnmarked` refuses each record whose run began up to then. Main had no such mark: a green run that was still on its way could bring a wrong record back after `made-record.mjs` or `test-record.mjs` had dropped it. The records go also when no mark can be written.
  3. *The removal has an end:* Node tries it again at once, three times. What remains then ends no run, and `pruneRecords` clears it.
- **Five rows** hold that. Red with a mistake: the old code of both; the old drop alone; a record written once only; written at its place; leftovers not cleared; no mark; a removal that gives up with an error; a mark that cannot be written keeps the record. **Not seen by a row:** a removal that is not tried again.
- The first of the rows was red twice on good code, because it did not allow a folder that is left. It now clears first, and was green in the runs after that.

- **Still open: the last criterion**, the generators at a second start of one real round, before and after. The replay of round 3 (1,400 s, then 50 s, at 8f5e13079) shows what a second start asks, but it is no start of a gate. The first round that has this task on main gives the figure.

**With T-P6-738, which is on main**
- It lets a branch that changes the packages stand in a shared gate. The kept answers were asked for before its installation, and what is installed was read once for the whole run. When main got other packages during a gate, an answer made with the old ones could have counted.
- Now the packages of a tree are installed before the question and before the records are asked, and what is installed is read again after each installation. A row holds it.
- One row of T-P6-738 now expects `start early` at the second start, because the records are asked at each start.

**Mistakes made on purpose** after the first handoff, nine more, each red: a path not refused that the row does not name; a folder of the row not counted as named; the end of a link forgotten; builds of Lean, packages, or the own folder counted as written; the packages not read again after an installation; the answer asked for before it; the records asked with other packages.

**Run on baaeed332, green:** static-steps and source-readers; types of the tests; the six changed test files with their records (404 rows); `check-gate-readers` over all 1,235 records. `affected-tests.mjs --run` was still under way when this was written. **Not run:** a gate with real branches and the replay on this head, the full check.

### 2026-12-31T00:59Z · obj-O1-rev-430 · review → done (head 18ff515b8)
  - **Did:** read the change and its repairs after my first round (what a run wrote, the cost of a recorded run, the header), the join with T-P6-738, and the new drop and write of the test records with their marks. Approved.
  - **Acceptance:** five of six criteria are met. The last one, the generators at a second start of a real round, stays open and unticked: the first round with this task on main gives the figure. Whole suites: in the gate.
  - **Tree:** baaeed332 on 08b3cb064, own worktrees; 18ff515b8 changes the task file only.
  - **Probes:** programs in a temporary folder that drop and write one record folder at the same time, to see how the removal behaves; Node 26.13 tries it again at once, without waiting. No mistake planted.
  - **Commands:** on 01c1b3753 (the same code but for `dropRecord`): the tests of the gate with handed-over, declared-inputs, script-limits, blocking-calls-guard and source-rows-guard: 431 of 432 green. On 09212a560: made-record and test-record, 289 green. On baaeed332: made-record, 30 green. Static steps on 09212a560 and baaeed332: the partial run passed.
  - **By the author, not repeated by me:** source-readers, `check-gate-readers` (1,235 of 1,235 test files with a record), the types of the tests, the six changed test files with their records (404 rows), the times, the mistakes made on purpose. `affected-tests.mjs --run` had not ended when I wrote this; the author reports a red file to the landing place.
  - **Not run by me:** a gate with real branches, the replay on this head, the whole suites; `pnpm check`.
  - **Limits:** a removal that is not tried again is seen by no row. Old answers are not cleared away. The digest and the tests of tsir are always asked again.
  - **Recordings, regenerated artifacts, flakes, baseline-only:** the one red was a fault of timing in `tests/gate-stages.test.ts`, "the queue knows of the quick checks while they run, and no longer" (ENOENT of `owner.json`). It comes from T-P6-733 and is on main too; the file was green three times of three on baaeed332. T-P6-747 repairs it.
  - **Valid for:** 18ff515b8, and each rebase of it whose range-diff shows only equal commits.

### 2026-12-31T01:15Z · obj-O7 · done → review
**Two red rows in `tests/kept-results.test.ts`**, which I had not run; O3 found them. They counted the marks, and a dropped file has one more since baaeed332.
- The mark stays. Without it, a green run that began before the drop could write the refuted record back. It is on the hash of one file name, so no record of another file is ended. Records last 3 days and marks 14, so the common mark that takes the place of old ones ends nothing that would still count.
- What is otherwise than before: a green run of the same file that began before the drop and ends after it, also with other inputs in another worktree, loses its record and runs once more. The comment of `dropRecord` says so.
- The rows name the marks now, and ask which files are reused afterwards. Red with a mistake: the drop marks the other files too; it marks nothing.
- `affected-tests.mjs --run` was stopped on the coordinator's order. 5 of its 431 files had run, green; the gate of the round runs all.

**Run on d261eaeb3, green:** `tests/kept-results.test.ts` whole, static-steps, types of the tests.

### 2026-12-31T01:17Z · obj-O1-rev-430 · review → done (head da38d6a7b)
  - **Did:** judged the mark that `dropRecord` places on a file, which made two rows of `tests/kept-results.test.ts` red, and read their repair. The mark is right: it closes the way back for a record that a red run has just refuted, it is as wide as the drop itself, and it can only make a file run once more. The rows now name the marks and ask which files are reused. Approved.
  - **Acceptance:** as in my entry for 18ff515b8: five of six criteria are met, and the last one stays open until the first real round. Whole suites: in the gate. The test files that count or list what the round changes run once on its join, at landing place 2.
  - **Tree:** da38d6a7b, own worktree. After d261eaeb3 only the task file changes.
  - **Probes:** none.
  - **Commands:** on da38d6a7b the rows "an error of no file …" and "… ends no record of the others", with those of the same names: 9 passed, exit 0.
  - **By the author, not repeated by me:** `kept-results` as a whole (43 rows), static-steps, the types of the tests, the two mistakes made on purpose.
  - **Not run by me:** the whole suites; `pnpm check`. I had not run `kept-results` before my first entry, and that entry did not say so.
  - **Limits:** a green run of the same file with other inputs, under way in another worktree when the file is dropped, loses its record too.
  - **Recordings, regenerated artifacts, flakes, baseline-only:** none new.
  - **Valid for:** da38d6a7b, and each rebase of it whose range-diff shows only equal commits. It takes the place of my entry for 18ff515b8.

### 2026-12-31T03:24Z · obj-O7 · note after the landing
The figure for the last criterion, measured by landing place 2 in the round that brought this to main (`run-generators.mjs`, wall time):
- first start, db1f965c1, load about 100, at low weight: 8 min 23 s;
- second start, 5691df2ce, load about 40, not at low weight: 70 s. Of it 46 s are `verify`, which ran again because something that it reads had changed; the others said that they were not run.

Load, weight and base differ between the two, so this is no clean comparison, and there is no figure for a second start without this task. The criterion stays open for the coordinator to judge.

### 2026-12-31T05:43Z · obj-O7 · the last criterion, judged by the coordinator
Met, by the round of 05:52 (CET) at landing place 2, 2026-12-31: `verify` ran once for four branches, the four other generators of the log were not run because nothing that they read had changed, and the part of the generators took under two minutes. The log is `.tmp/together-055243.log` of the worktree `tsl-landing-2`, which does not stay. There is no clean figure for the same round without this task: the first start of the round that landed it took 8 min 23 s, under more load and at low weight.
