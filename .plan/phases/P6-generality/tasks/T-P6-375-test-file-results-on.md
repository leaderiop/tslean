---
id: T-P6-375
title: "Use the results per test file in the pre-merge gate and in the check of main"
phase: P6
lane: process
status: done
owner: obj-O3-375
claimed_at: 2026-12-27T00:14Z
size: M
priority: critical-path
depends_on: [T-P6-374, T-P6-363]
human_gate: null
touches:
  - "scripts/heavy.mjs"
  - "scripts/run-check.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/test-record.mjs"
  - "scripts/lib/test-record-trace.c"
  - "scripts/lib/suite-record.mjs"
  - "tests/test-record.test.ts"
  - "scripts/lib/record-key.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/test-record-run.mjs"
  - "scripts/lib/output-baseline.mjs"
  - "scripts/check-steps/README.md"
  - "tests/test-reuse.test.ts"
  - "tests/suite-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-375 — Use the results per test file in the pre-merge gate and in the check of main

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
An unchanged test file is not run again on this machine, whoever ran it first.

## Why
In three days agents ran test files 11,774 times by name, 893 different files.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Only after the shadow report shows zero wrong skips over at least 100 merges.
2. The output says for every file: ran, or reused from which commit.
3. Once a day the check of main runs everything with no reuse; a difference turns the reuse off and is reported to the owner. CI never reuses.
4. `TSL_CHECK_FRESH=1` runs everything, as today.
5. `scripts/lib/test-record.mjs` has a copy of the rules of `scripts/lib/suite-record.mjs` for the environment, the installed packages and the versions of the tools (another task held that file during T-P6-374). Make them one module that both use, before anything is reused.
6. The key holds every variable of the environment but the ones of the session. Measure how often an agent, the pre-merge gate and the check of main get the same key for the same tree, and name the variables that differ. A variable leaves the key only with the reason why no test can see it.
7. A key says nothing about what another test file leaves in the same vitest worker (`isolate: false`, T-P6-379). Reuse waits for T-P6-379, or the daily run without reuse is the only thing that finds such a difference: say which of the two holds.
8. The tracer does not see the calls that change the rights, the owner, the times or the length of a file by its path, that watch it, or that ask about its file system (`chmod`, `fchmodat`, `chown`, `utimensat`, `truncate`, `inotify_add_watch`, `statfs` and their other forms). Add them to its table, with a row each in the tests as the other calls have, and measure again.
9. The shadow report of T-P6-374 printed two skips of red files; both were 30 s timeouts under load. "Zero wrong skips" in instruction 1 means failures that a change caused: a red file that was skipped is run again alone at its commit, and the report names it.

## Acceptance criteria
- [x] A planted failure in a leaf file, a fixture, a Lean file and an installed package each turn the right test red
- [x] The median time of the check of main before and after, over 10 runs each, is in the handoff (before: 1,772 s; the ten runs after can only exist after the merge: deferred by the orchestrator, 2026-12-27)
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T20:33Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- Target (D-33, owner): the test part of the check of main takes 3 minutes for the middle change, against 27. Report the distribution over the last 100 merges, and name the ten test files that cost most in what is left.

### 2026-12-26T21:08Z · wf198-impl-T-P6-374 · plan amendment (PROTOCOL §6.3)
- Instructions 5 to 7 and two `touches` (`scripts/test-record.mjs`, `scripts/lib/suite-record.mjs`), from what T-P6-374 found and could not do inside its own touches.

### 2026-12-27T00:12Z · wf198-rev-T-P6-374 · plan amendment (PROTOCOL §6.3)
- Instructions 8 and 9 and `scripts/lib/test-record-trace.c` in `touches`, from the review of T-P6-374.

### 2026-12-27T00:26Z · wf198-impl-T-P6-375 · plan amendment (PROTOCOL §6.3)
- `touches` + the one module of the key (instruction 5, `scripts/lib/record-key.mjs`, with the import of `output-baseline.mjs` and the tests of the suite records), the module that decides what runs (`scripts/lib/test-reuse.mjs`, `tests/test-reuse.test.ts`), the runner of one file and the list of the knobs of the check.

### 2026-12-27T09:53Z · obj-O3-375 · claimed → claimed
- Did: takeover. obj-O3-375 owns this task from here; wf198-impl-T-P6-375 was stopped by a usage limit and left its work committed at 7b545fbbe on `tsl/T-P6-375-*`.

### 2026-12-27T10:00Z · obj-O3-375 · plan amendment (PROTOCOL §6.3)
- The two paragraphs of this task in PROTOCOL §9 and §9.2 are on `main` ("from the merge of T-P6-375 on"), so `touches` lets go of `.plan/PROTOCOL.md`: T-P6-392 may take it.

### 2026-12-27T10:12Z · obj-O7 · note from T-P6-393
- The run without reuse (instruction 3) also sets `TSL_TEST_FRESH=1`: the front tests then share no extraction and keep no checker process (`packages/front/test/support/reuse.ts`, on `tsl/O7-shared-extractions` until it is merged). The panic sweeps then start a checker per panic, so measure their time before you choose the hour.

### 2026-12-27T14:23Z · obj-O3-375 · in-progress → review
- Did:
  - `scripts/lib/record-key.mjs` is the one module of the key (instruction 5); `scripts/lib/test-reuse.mjs` decides per test file: `reused from <commit>`, `alone` (a traced process of its own that is test and measurement), or `runs in vitest` with the reason. `run-check.mjs`, `heavy.mjs` (whole suites) and `test-record.mjs` use it. The tracer has the calls of instruction 8, a row each.
  - A run leaves a record only for what it saw. The key is computed first; anything it looked at that changed while it ran (also edited and put back, a link, an installed file, settings, the packages) leaves none. A Lean build that is not made from the sources, or an object without a source, leaves none.
  - The runs alone have the `.tmp` of the worktree as TMPDIR. Before, the records of a check named its own folder and 173 of the most expensive files were never reused.
  - **Without reuse** (instructions 3 and 4): the first full check of a commit of `main` after 23 hours, by itself, so in the normal run of the sentinel; by hand `TSL_CHECK_FRESH=1 TSL_CHECK_TRACKERS=1 TSL_CHECK_PROFILE=ci pnpm check`. It also sets `TSL_TEST_FRESH=1` (T-P6-393 and T-P6-383: shared extractions, kept checkers) and `TSL_LEAN_PROBE_CACHE=off` (T-P6-114: kept answers of Lean; an existing switch outside the key, so the 17,676 kept answers stay valid). A wrong record makes the check red and turns the reuse off on the machine until `node scripts/test-record.mjs on`. CI never reuses.
- Acceptance:
  - 1, planted changes: rows of `tests/test-reuse.test.ts`, each with a real vitest over a small repository: leaf source, fixture (edited, new, deleted), Lean source, installed package → the test that reads it runs and is red, the others are reused.
  - 2, **not ticked**: the median of `STEP vitest` over the last 10 checks of `main` before is 1,772 s (973, 944, 1877, 2401, 1379, 1402, 1681, 1862, 2221, 2056). The ten checks after can only exist after the merge.
  - 3, `pnpm check`: deferred to the sentinel (PROTOCOL §9.2), not run.
  - `npx vitest run` of spread-calls, lean-probe-cache, vitest-projects, test-tree-purity, suite-record, check-plan, heavy-queue, run-check, run-check-known-failures, test-record, test-reuse (`--maxWorkers=4`, load 60 to 80) → exit 0, 856 passed. `pnpm typecheck:packages` → exit 0. Front hygiene, Lean seam and `check-plan.mjs --touches-diff T-P6-375` → ok on the head before the switch of the Lean answers.
- **Other plants, all answered with a run and not a skip:** a file that only re-exports, JSON, what a child of a child reads, a file outside the repository, a file that appears or goes, a new `m.ts` before `m/index.ts`, a new file for `import.meta.glob` and `fs.globSync`, `imports` and `exports` of a package.json, tsconfig (`useDefineForClassFields`, and through `extends`), vitest.config.ts and what it imports, the lockfile, Node on PATH and the Node that runs, a tool, the Lean version, a variable, the state of git, another worktree with other content, red before, green only at the second time, a truncated or edited record, an interrupted run. On the real tree, 8 test files, 17 changes that some of them read and 4 that none reads: each ran exactly when it reads what changed; all 8 were reused after everything was put back.
- **Measured** (`node scripts/heavy.mjs --kind suite -- node scripts/run-check.mjs --tests-only`, 4 workers, on 9a0308ee4, a loaded machine: load 35 to 120; wall without the queue; processor = user + system):

  | run | reused / alone / vitest | test step, wall | processor |
  |---|---|---|---|
  | no records | 0 / 868 / 3 | 4,695 s | 7,780 + 4,744 = 12,525 s |
  | nothing changed | 831 / 0 / 40 | 544 s | 1,476 + 811 = 2,288 s |
  | one line in `packages/translate/src/expr/call.ts` | 428 / 403 / 40 | 2,695 s | 5,090 + 2,456 = 7,546 s |
  | one line in `packages/front/src/lower/call-flows.ts` | 528 / 303 / 40 | stopped after 17 of the 303 | about 7,000 s, an **estimate**: 5,356 s of recorded test time at the 0.89 processor seconds per second of the row above, plus the 2,288 |

  About 14 minutes of the wall time of the first run were one test file that hung under the tracer; it is red at once now.
- **What recording costs.** 24 files taken by a hash (none above 45 s): in one vitest 67 processor seconds, each in its own process 109, with the tracer 128. So 0.8 s a file for the tracer and 1.75 s for the own process; over 868 files about 700 s and 1,500 s, together about 2,200 of the 12,525. That leaves about 10,300, the figure of the last ordinary checks. The large files are not in the sample, so this is an estimate. System time is not the tracer: it is 35 % in the run where nothing was traced and 38 % in the first; the tests that start Lean, Lake and git make it. A compile cache for Node did not lower the start clearly (2.3 → 2.2 s user), so nothing was changed for it.
- **Against D-33 (3 minutes, 1,000 processor seconds for the middle change): not reached.** Nothing changed costs 2,288 s, a change of the translator 7,546 s: 428 of 871 files are reused, but they are the cheap ones, so 40 % of the processor time is saved and not 49 %. By the recorded times 53 % of the test time depends on `call.ts` and 48 % on `call-flows.ts`. The replay of T-P6-373 over 418 landings says the same: 57 % of the test time still runs on average, median 62 %, 70 % for changes with source.
  - Always run: 39 files without a key, 1,735 s of 11,112 s of test time (15.6 %; T-P6-404 has them), and `test-reuse` and `test-record`, which start the tracer and cannot run under it.
  - The ten most expensive files left after the change of the translator (s): test-reuse 464, generality-proofs-step 393, verify-project 359, ts_lean_verify.steps 333, drt-primitive-unions 277, drt-derived-field-names 274, compare-outputs 259, analyze-lean-replay 244, zone-window 224, compiled-fixpoint 214.
- Instruction 6: the environment of the sentinel's process, of the gate and of an agent differ in no variable that the key keeps. Instruction 7: T-P6-379 is done, and the daily run finds what is left.
- Tree: the parent of this commit; base 4dcbd209e
- Baseline-only: no
- Probes: 16 hand mutants on the key, the refusals, the scratch folder and the daily switches, 16 killed. The exception for vitest's file of times was not mutated; rows cover both directions.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the commits of `tsl/T-P6-375-test-file-results-on`
- Deviations:
  1. Instruction 1: the shadow report of T-P6-374 stands (two skips, both timeouts under load); it was not measured again with the final key.
  2. The front run was stopped by me after 17 of its 303 files, to not hold up the merge; its count of reused files is measured, its cost is an estimate. All runs were on 9a0308ee4. Later commits change the key module (vitest's file of times is no longer an input, which gives recorded-tsir-fresh and stryker-lean-skip, 217 s, a chance of a key), the tests of this task, and the switch of the Lean answers. The runs were not repeated.
- Open / not covered:
  - A record does not know: a time limit that is hit only under load; a Lean toolchain edited in place under the same version; limits of the process and the umask; times of files; what another test leaves in a shared worker. The daily run is the net for these.
  - `memoInTests` and what one file keeps for itself stay in the daily run; they are not reuse between runs.
  - The first check after the merge finds no records for these scripts and is as slow as the first row. Every later change of the key modules or of the tracer does the same. Records end after 3 days.
  - The first daily run is long: the four panic sweeps alone take 324 s and 762 processor seconds with 4 workers (407 passed, load about 60), and `packages/translate` without kept Lean answers took 3,210 instead of 1,033 processor seconds in T-P6-114.
  - `tests/test-reuse.test.ts` is one file of 73 rows in a row, 400 to 490 s under load: with everything reused it alone sets the wall time. Splitting it into three or four files is the next cheap gain.
- Next: nothing must change in the sentinel. Optional there: say it when a log has `THE REUSE IS OFF` or `A RECORD WAS WRONG`; fill the records right after the merge with `node scripts/heavy.mjs --kind suite -- node scripts/test-record.mjs measure`.

### 2026-12-27T15:10Z · obj-O3-rev-375 · review → done (approved, with repairs)
- **Wrong skips.** 33 planted changes (28 in something one of the files reads) over 22 real test files (packages, features, tests, a test that reads the neighbour repository, two that run Lean), after each one every one of the 22 run in vitest: no red file was skipped. 14 more plants against 30 small test files of my own, each with one unusual way to an input: eight wrong skips. Of these ways only the `retry` is in a real test file, as far as I looked. Seven are repaired, each with a row in the tests:
  1. a build of Lean that was missing (a test skips without it) and is there now;
  2. a `node_modules` outside the root and `packages/*`, which the key of the packages does not read;
  3. the notes of the installation (`.vite`, `.pnpm-workspace-state`), all but `.modules.yaml`: every vitest reads that one and it holds a time;
  4. a file asked about through `/proc/<pid>/cwd`: no key;
  5. a link in a folder of a path that is turned elsewhere, also through a chain of links;
  6. a file of a listed folder that becomes a link with the same content;
  7. a test that is green only at a later `retry`: no key (`tests/mutation-enumerate.test.ts` has `retry: 2`).
  The eighth stays: rights of a file other than "can be started", because git does not keep them either and the umask of a worktree would end every key.
- **The daily run did not repeat the check-steps**, whose records live for a week. Now the first full check of a commit of main in a day sets `TSL_CHECK_FRESH=1` for the steps too. The vitest phase takes that variable away again, because tests that start the check or the queue would inherit it.
- **Worktrees did not share records.** pnpm writes four start scripts in one of two ways to the same file, by chance; so 25 worktrees had one key and the sentinel with four others a second one, for the same packages. The key now takes the place of the file. After it, 150 test files recorded in one worktree were all reused in another one. The records of whole suites gain the same.
- Also tried: a planted wrong record on the real tree → red, `A RECORD WAS WRONG`, the reuse off, `on` turns it on without records; `GITHUB_ACTIONS=true` and `TSL_CHECK_PROFILE=local` → nothing reused; two runs at once on the same files → both green, all records whole; a run stopped by SIGTERM → no process left, no record. A red file is never kept as green: `writeRecord` gets only `measure` with a green run, and a note without a key.
- Mutants: 19 by hand, 18 killed, one survived (`found.size > 1`, a file found and then not found) and is killed by a new row.
- Not covered, beside the list above: rights of files; the date in a program that is not Node (`date`, Lean); limits of a cgroup. The daily run and the end of a record after 3 days are the net. A test file red under load and green alone, in a daily run whose failures are not all load flakes, turns the reuse off although no record was wrong: that costs time, never truth.
- `pnpm check`: deferred to the sentinel.
- Gate (PROTOCOL §9.2, on 039fd61b0): the tests of this task, suite-record, vitest-projects, test-tree-purity, unsound-programs-open-tasks, check-plan, heavy-queue, run-check, compare-outputs, step-record, load-flakes and every guard: 30 files, 1,327 passed and one red, a path in a row of mine that test-tree-purity could not read; repaired, both files run again: 191 passed. `pnpm typecheck:packages` 0, front hygiene ok, the 17 static steps exit 3. With the two variables of the daily run set: 24 files that know them, 1,821 passed.

### 2026-12-27T16:15Z · obj-O3-375 · done → done (repairs after the merge, `tsl/O3-disk-type-and-cores`)
- **ALL RECORDS BECOME STALE ONCE** when this lands: it changes the key module and the tracer. The first check after it runs every test file. The coordinator chooses the moment. It stands on `tsl/fix-daily-in-scratch`, which lands first.
- Did:
  1. `test-record-trace.c`: `fstatfs` by `/usr/bin/rm`, `chown` or `chgrp` counts as a look at the folder, no longer as "asks how full a disk is". gdb shows the call: `rm` → `rpl_fts_read` → `fts_build` → `filesystem_type` → `fstatfs`; `chmod` does not make it, nor does `rm` with one link per folder (btrfs).
     **What separates the two questions is the program.** The call answers both at once, and nobody can see which half is read; the folder does not separate them, because a program can ask for the free space of a folder it made. These three programs ask for the kind only, to choose the order of their calls. They are known by their file in `/usr/bin`, whose content is in the key; a copy with the same name in another place is not one of them. Every other program that asks has no key, as before.
  2. `record-key.mjs`: `machine()` holds the number of processor cores, all of them and those the process may use. It counts for whole suites too.
  3. Found on the way, `test-record.mjs`: everything under `/dev` was left out as a part of the machine, also `/dev/shm`. A test that read a file there, or asked for its free space, had a key that did not know it: a wrong skip was possible. No test file names a file there today. `/dev/shm` counts like every other folder now.
- Acceptance: `tests/test-record.test.ts` with TMPDIR on tmpfs (`/tmp`) and on btrfs → 161 passed each; the row "what the run wrote is no input" is unchanged. `tests/test-reuse.test.ts` → 77 passed. suite-record, test-tree-purity, vitest-projects, compare-outputs → 210 passed. `pnpm typecheck:packages` 0, front hygiene ok, Lean seam ok. `pnpm check`: deferred to the sentinel.
- **Records lost under /tmp and not in the worktree: none found.** Of the 875 recorded test files none starts `rm`, `chown` or `chgrp`. Four files with a key start a program that contains such a walk or call (`chmod`, `grep`, `flatpak`): run under the old tracer with TMPDIR=/tmp, with 24 more taken by a hash, all 28 kept their key. The other files were not run there. And every run that leaves a record has the `.tmp` of its worktree as TMPDIR (`withScratch`), so only a worktree that is itself on a tmpfs could lose one; a plain `npx vitest run` leaves none anywhere. The gain is the green row and a safe rule, not more records.
- Probes: 10 hand mutants, 9 killed: the restriction to `fstatfs`, the question for the program, the program by its name alone, each of three names, `/dev/shm`, both numbers of cores. The tenth, `chmod` out of the list, survived: `chmod` never asks, so it is not in the list.
- Tree: the parent of this commit. Baseline-only: no. Regenerated artifacts: unchanged. Flakes: none. Deviations: none beside 3.

### 2026-12-27T16:40Z · obj-O3-rev-385 · done → done (review of the repairs above: approved)
- `rm` by its exact file: started directly, by `exec`, `env`, `xargs`, `/bin/rm`, a link, a wrapper on PATH, the `rm-guard` script of Claude's shells and under another argv[0], `/usr/bin/rm` is among the looks each time, so its content is in the key. Started by `ld.so`, and `find -delete` or `mv` between file systems: no key, as before. No busybox here; it would have no key either.
- `/dev/shm`: a file there is an input also through a link, `/dev/stdin` and `/dev/fd/N`; through `/proc/self/fd/N/` there is no key. `/run` always counted.
- Cores: 32 and 32 for the sentinel, the queue and the agents, one cgroup without a limit: no records are split.
- Not covered, and used by no test: POSIX message queues (`/dev/mqueue`), System V shared memory, the user's part of `/sys/fs/cgroup`; a file outside the repository that a run reads and then removes is recorded as absent (older than this change).
- Probes: 6 mutants, 5 killed. The sixth writes nothing for the call instead of a look: equivalent, the folder was opened before, and that is a look.

### 2026-12-28T06:52Z · obj-O3-375 · done → done (note: files that run together have no record)
- Measured, processor seconds per file, alone against many in one vitest: `front` 6.6 and 3.1 (30 files), `translate` 3.9 and 1.0 (30, alone with the tracer), `tsir` 1.4 and 0.4 (15). The tracer costs little: 6.9 against 6.6 for `front`.
- **No task, by the coordinator:** what a process read cannot be told apart by file when it runs several, so none of them gets a record, and all run again next time. T-P6-477 and T-P6-479 cut the start instead.
