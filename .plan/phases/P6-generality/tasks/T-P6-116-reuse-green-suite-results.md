---
id: T-P6-116
title: "A package suite that passed on a tree is not run again on the same tree"
phase: P6
lane: process
status: done
owner: wf138-impl-T-P6-116
claimed_at: 2026-12-24T02:09Z
size: M
priority: critical-path
depends_on: [T-P6-115]
human_gate: null
touches:
  - "scripts/heavy.mjs"
  - "scripts/lib/suite-record.mjs"
  - "tests/suite-record.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-116 — A package suite that passed on a tree is not run again on the same tree

> **Filed 2026-12-23 by the orchestrator** after the owner's message of the same day ("a better solution to have a better developement experience, we are wasting a lot of time").

## Goal
A reviewer, a fix round or a rebase over plan-only commits reuses a recorded green suite of the same code instead of repeating it.

## Why
Measured from the agent logs of waves wf132 to wf136 (87 agents, 57.0 agent-hours; each call is counted once, by its main command): full checks 14.2 h, targeted tests 9.4 h, whole package suites 8.9 h, waits for load 6.4 h, other waits 6.8 h, thinking and writing 4.4 h.

The 87 agents were 25 implementers, 36 reviewers, 13 fixers and 13 trains. Reviewers repeat the whole suites that the implementer has just run, often on the same code.

## Decision
- This is finding T4 of `.tasks/FINDINGS.md` again (the full check is slow and oversubscribes the machine). It is filed in P6 so that the running programme exit T-TRK-EXIT is not reopened. Related: T-P6-115.
- D-01 (the full check stays a gate every task can rely on). No assertion is removed and no merge skips the full check.

## Read first
- PROTOCOL §7, §9, §9.1 step 6

## Instructions
1. `scripts/heavy.mjs --kind suite` records command, git tree hash without `.plan/` and `.tasks/`, toolchain versions, exit code, counts and time. It records only a clean worktree.
2. The same command on the same recorded tree prints the record and exits 0. A red run is never reused. `--fresh` runs it anyway.
3. Amend PROTOCOL §9: the reviewer may rely on a record made by the script, and still runs the task tests, their own mutants and their own probes. The full check before a merge is never reused.
4. Decide whether files the suites read under `.plan/` or `.tasks/` make the exclusion unsafe; if so, hash those too.

## Acceptance criteria
- [x] `npx vitest run tests/suite-record.test.ts` → exit 0: reuse on the same tree, a run on a changed source, fixture, lockfile or dirty worktree, no reuse of a red run
- [x] `npx vitest run tests/check-plan.test.ts` → exit 0
- [x] `node scripts/check-plan.mjs` exits 0
- [x] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- A record typed by hand in a handoff is no evidence; only the script writes one.

## Out of scope
- Reusing full checks.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T03:23Z · wf138-impl-T-P6-116 · in-progress → review
- Did:
  - `scripts/lib/suite-record.mjs`: `suiteKey` hashes everything a package suite could depend on; `writeRecord`, `readRecord`, `greenCounts`. Records are in `${XDG_CACHE_HOME:-~/.cache}/tslean/suite-record`, for at most three days.
  - `scripts/heavy.mjs`: `--kind suite -- npx vitest run packages/<pkg>` looks for a record before it queues and again when it is admitted, prints `REUSED …` and exits 0, or runs and prints `RECORDED …`. `--fresh` runs anyway. Other commands and full checks have no record.
  - PROTOCOL §9 (Recorded suites) and §14. `vitest.config.ts`: one `SPAWNING_TESTS` entry (§8, not in `touches`).
- What is in the key: the command, every committed file (content and mode read from disk, not taken from the git index), the content of `node_modules`, the versions of node, Lean and z3, host, kernel, time zone, every environment variable except those that name the session, and the script itself. No key, so the suite runs: a modified, untracked or unusual ignored file, `TSL_LAKE`, a package linked from outside, a tool that fails, GitHub Actions, `TSL_CHECK_PROFILE=local`. No record: an edit during the run (also one taken back: change times), a stopped suite, output without a green summary. A red run replaces the green record of its key.
- Instruction 4: leaving out all of `.plan/` and `.tasks/` is **unsafe**. The seam gate (`scripts/check-lean-seam.mjs`, run by `packages/cli/test/lean-toolchain.test.ts`) scans every `.ts`/`.mjs` file of the repository, those directories included. Only their `.md` and `.json` files are left out; a program there counts. Evidence: the access times over a whole `packages/cli` run (0 of the `.plan/` and `.tasks/` files read), and a test that no file of `packages/` names the two directories outside a comment. The access times of the other five suites were not measured. The suites under `tests/` do read the plan, so only package suites have a record.
- Not in the key: `.lake/build` (Lake brings it up to date from the committed sources), system libraries and the date (bounded by the three days). The checksum finds a damaged record, not a forged one.
- Acceptance:
  - `npx vitest run tests/suite-record.test.ts` → exit 0, 61 passed
  - `npx vitest run tests/check-plan.test.ts` → exit 0 (before and after the PROTOCOL edit)
  - `node scripts/check-plan.mjs` → exit 0
  - `TSL_CHECK_PROFILE=ci pnpm check` exits 0: deferred to §9 step 5
- Full check (§7 exception (a)), `node scripts/heavy.mjs --kind full -- env TSL_CHECK_PROFILE=ci pnpm check` on tree 090158a3b → **exit 1**: every check-step green, 18390 tests, the 3 known failures and **1 unexpected**: `tests/test-tree-purity.test.ts` "holds for every script". It was mine: the tripwire is not scope-aware and took a local name `dir` for a repository path. Fixed by renaming the variable (one function, no change of behaviour). Final tree: `npx vitest run` of test-tree-purity, suite-record, heavy-queue, check-plan, vitest-projects, pipe-12-lean-scripts and `packages/cli/test/lean-toolchain.test.ts` → exit 0, 431 passed. The full check was not repeated: the reviewer's one run covers the final tree. An earlier start was stopped by me after a minute, to add the rule for stopped suites. baseline-only: no (before the fix).
- Gates: `pnpm typecheck:packages` 0 (no typed file changed since); `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-lean-seam.mjs` 0; `node scripts/check-plan.mjs --touches-diff T-P6-116` 0.
- Package suites: none is touched. `packages/cli` ran for the access times → exit 0, 991 passed. Its first run was red: the seam gate found my first version (it started Lean by name; now the Lean port is asked), and two load flakes, `analyze.test.ts` "analyzes a project and writes a schema-valid report" (30 s timeout) and `drt-gate.test.ts` "a request that never answers is div?". 1-minute load 23.5 at the start of that run and 18.3 after its end (not read at the moment of the failures); the three files alone → 141 passed, load 16.5 after.
- Measured: `packages/tsir` REUSED in 0.6 s, against 49 s with its wait in the queue; the same record answered in a second worktree with its own installation (2.8 s); one edited line there made it run, without a record. For `packages/cli` a reuse saves about 7 minutes of run time.
- Mutations: 68 hand-applied, all killed by `tests/suite-record.test.ts`. By guard → killing test:
  - record directory (Actions, `local`, relative XDG path) → "none are kept on GitHub Actions …"; command grammar → "the whole of one or more packages …", "other commands and the full check always run"
  - `GIT_*` removed, git exit code → "the caller's GIT_* variables …", "an index that git cannot read"; status, untracked, ignored, `.plan/` pattern → "a dirty worktree always runs", "an ignored file that is not known", "a commit of .plan/ …", "a program in .plan/"
  - content, mode, link of a committed file → "keeps the size and the time", "an execute bit", "a committed link"; installed files, start scripts, links in and out, pnpm's own files, no installation → "changes with an installed …", "a package linked …", "is the same for another session …"
  - each part of the key (command, tree, installed, tools, zone, environment), session variables, repeated PATH entries, `<root>` → "changes with …", "is the same in another worktree"; missing and failing tools → "a missing tool …", "a tool that fails", "a compiler that fails"
  - change during the run (key, change time) → "a worktree that changed during the run"; summary → "exit 0 without the summary", `greenCounts`; signal, stopped suite → "a suite ended by a signal", "a suite that was told to stop"; red replaces green → "a red run takes the green record …"; key, checksum, exit code, age, future, cleanup → "the record file"
  - `--fresh`, both look-ups, open pipe, unwritable directory → the tests of the same names
  - Survivors on the way: the git exit code (test added), the grammar check in `heavy.mjs` (assertion added), an explicit slot release that the exit handler already does (removed).
- Open: a caller whose PATH or other environment differs from the recorded run gets no reuse, by design. T-P6-118 adds another reader of green results; it does not share this key. / Next: review; §7 exception (a) makes it a solo full check.

### 2026-12-24T03:33Z · wf138-rev-T-P6-116 · review → in-progress
- Verdict: **changes requested**. The behaviour is right in every probe; four guards or parts of the key can be removed with all tests green (§7 implementer mutations), and one test does not test what its name says. Only `tests/suite-record.test.ts` has to change for the first four.
- Findings:
  - [ ] **F1 (safety).** `scripts/heavy.mjs`, `keep`: "A red result is kept even then". Mutation `reason === undefined && exitCode === 0 && !unchangedSince(…)` → `reason === undefined && !unchangedSince(…)`: 61 of 61 pass. Not equivalent, shown in a small repository: green, then a `--fresh` run that is red while the tree is edited, then the tree restored; the real script runs the suite again, the mutant prints `REUSED` with the old green record. Add that test.
  - [ ] **F2.** `tests/suite-record.test.ts`, "changes with the order of PATH": it puts a new directory `/opt/x` in PATH and changes no order. Mutation `[...new Set(value.split(":"))].join(":")` → `[...new Set(value.split(":"))].sort().join(":")` survives. Compare two PATHs with the same entries in another order (and keep the new-entry case under its own name if wanted).
  - [ ] **F3.** `suiteKey`, `machine`: without `os.hostname(), os.release(), os.arch()` all tests pass; only the time zone is tested. The handoff names host and kernel as parts of the key, but its mutation list ("each part of the key") leaves them out. Add a test per value (for example `vi.spyOn(os, …)`), or remove a value that is not wanted.
  - [ ] **F4.** `suiteKey`, `script: sha256(readFileSync(import.meta.filename))` → `0`: all tests pass. It counts when the script of another checkout is called (§14, the copy of the primary checkout), where the tree does not hold it. Add a test (a copy of the module with one more comment gives another key), or remove the field with a justification.
  - Optional, not a condition: when a clean tree has no record for its key, nothing is printed. With only `TERM` or `TMPDIR` different, the command went to the queue without a word, and the caller cannot see why. One line, such as `no record for this key`, would help.
- Acceptance, on the branch rebased onto 3416710ca (plan commits only, no conflict):
  - `npx vitest run tests/suite-record.test.ts` → exit 0, 61 passed
  - `npx vitest run tests/check-plan.test.ts` → exit 0, 235 passed
  - `node scripts/check-plan.mjs` → exit 0, 821 tasks valid
  - `TSL_CHECK_PROFILE=ci pnpm check`: not run (§9 step 5 runs only when approving). It is owed as a **solo** run (§7 exception (a)).
- Tree: 83ae01b5e8eac3d64644ed8a9995721d5361add7; base 3416710ca
- Baseline-only: not established (no full check)
- Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-lean-seam.mjs` 0; `node scripts/check-plan.mjs --touches-diff T-P6-116` 0; tracker diff empty; `npx vitest run` of test-tree-purity, heavy-queue, vitest-projects, pipe-12-lean-scripts and `packages/cli/test/lean-toolchain.test.ts` → exit 0, 135 passed
- Probes: 29 mutants of my own in throwaway clones: 24 killed, 5 survived. Four are F1 to F4; the fifth added `TSL_[A-Z]+` to `SESSION_ENV`, which misses the real names with an underscore, so it proves nothing and is no finding ("a variable nobody listed" covers the general case).
  - Real use: `heavy.mjs --kind suite -- npx vitest run packages/tsir` ran and was recorded (2134 passed, record db3a794fb5f0267f); another session id and a repeated PATH entry → `REUSED`; another `TERM`, or no `TMPDIR` → not reused.
  - Instruction 4: the import closure of the 13 scripts that package tests load or start, and of `vitest.config.ts`, names `.plan/` and `.tasks/` only in comments. This supports leaving out their `.md` and `.json` files for all six packages.
- Regenerated artifacts: none
- Flakes: none
- Deviations: 1. full check not repeated after the rename: accepted (the tripwire test is green here; the solo run is the reviewer's). 2. an earlier full check stopped: accepted. 3. access times for `packages/cli` only: accepted on the closure above. 4. load read before and after the run, not at the failure: accepted; of the three files I re-ran only `lean-toolchain.test.ts` (green), the solo run covers `analyze.test.ts` and `drt-gate.test.ts`. 5. `SPAWNING_TESTS` entry: accepted (§8). 6. no reuse with another environment: accepted.
- Open: none
- Next: implementer closes F1 to F4 with `mutation → killing test` lines. The next review re-runs those four mutants, then the solo full check and the merge.

### 2026-12-24T03:40Z · wf138-impl-T-P6-116 · in-progress → review
- Did (commit a6694798d): F1 to F4 closed with tests, no change to the key or to what is recorded. The optional line is added to `scripts/heavy.mjs`.
  - [x] **F1**: new test "a red run takes the green record away also when the worktree changed during it and was then restored" (green, `--fresh` red with an edit during the run, tree restored: the suite runs again).
  - [x] **F2**: "changes with the order of PATH" now compares the same three entries in two orders. The former case is kept as "a new directory in PATH".
  - [x] **F3**: all three values stay in the key; one test each, "changes with os.hostname()", "… os.release()", "… os.arch()".
  - [x] **F4**: the field stays; new test "changes with the script that computes it: another checkout's copy may be called" (two identical copies of the module give one key, a copy with one more comment another).
  - Optional: before it queues, a package suite without a reusable record prints `heavy: nothing to reuse: <reason>`. The reason is what makes the key unknown (for example the file that is not clean), or `no green record for key <16 hex> (command, code, packages, tools, machine and environment)`. It does not say which part differs. Not printed with `--fresh`, nor for commands that have no record.
- Mutations, hand-applied one at a time, each followed by the whole `tests/suite-record.test.ts` (mutation → killing test):
  - F1 `exitCode === 0 && !unchangedSince(…)` → `!unchangedSince(…)` → the F1 test
  - F2 `[...new Set(…)].sort().join(":")` → "changes with the order of PATH"
  - F3 without `os.hostname()` / `os.release()` / `os.arch()` → the test of that name, for each
  - F4 script hash → `0` → "changes with the script that computes it …"
  - new line: removed, or printed also with `--fresh`, or without the unknown reason → "says why nothing was reused, before it waits"; without the null check → "other commands and the full check always run …"
- Acceptance:
  - `npx vitest run tests/suite-record.test.ts` → exit 0, 68 passed
  - `npx vitest run tests/check-plan.test.ts` → exit 0 (in the run below)
  - `node scripts/check-plan.mjs` → exit 0, 821 tasks valid
  - `TSL_CHECK_PROFILE=ci pnpm check` exits 0: deferred to §9 step 5
- Gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-lean-seam.mjs` 0; `node scripts/check-plan.mjs --touches-diff T-P6-116` 0; `npx vitest run` of suite-record, check-plan, test-tree-purity, heavy-queue, vitest-projects, pipe-12-lean-scripts and `packages/cli/test/lean-toolchain.test.ts` → exit 0, 438 passed. No package and no check-step input is touched, so no package suite and no step was run.
- Deviations: the full check was not run in this round. §7 exception (a) was used once in the first round (exit 1: one unexpected failure, since fixed), so no full check has been green on this branch yet; the reviewer's solo run is the first on the final tree. baseline-only: not established.
- Open: none. / Next: review, then the solo full check.

### 2026-12-24T05:31Z · wf138-rev-T-P6-116 · review → done
- Verdict: **approved** (`train: solo`, §7 exception (a): the diff touches `scripts/**`).
- Findings of the last review: F1 to F4 closed; each of the four mutants (F3 as three, one per value) is now killed by the test the implementer names. The optional line is there and tested.
- Acceptance, on head 9830edacb, base 3416710ca (`main` had not moved, nothing to rebase):
  - `npx vitest run tests/suite-record.test.ts` → exit 0, 68 passed
  - `npx vitest run tests/check-plan.test.ts` → exit 0, 235 passed
  - `node scripts/check-plan.mjs` → exit 0, 821 tasks valid
  - `node scripts/heavy.mjs --kind full -- env TSL_CHECK_PROFILE=ci pnpm check` → **exit 0**: 18397 tests, 0 unexpected failures, the 3 known ones; "run-check: all steps passed" (step 68 and the 7 test files of the profile are skipped)
- Baseline-only: yes
- Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-lean-seam.mjs` 0; `node scripts/check-plan.mjs --touches-diff T-P6-116` 0; tracker diff empty; `npx vitest run` of test-tree-purity, heavy-queue, vitest-projects, pipe-12-lean-scripts, mutation-scope, t-p5-08-adapter-boundary and `packages/cli/test/lean-toolchain.test.ts` → exit 0, 144 passed
- Mutations: 22 in a throwaway clone, each with the whole `tests/suite-record.test.ts`; 22 killed, 0 survived. F1, F2, F3 (3), F4; the new line (printed with `--fresh`, no null check, reason dropped, removed); a red run without a summary or not kept, change times, second key comparison, `.plan/` pattern widened, stopped suite, `--fresh` reusing, exit code of a record, absolute links, modules of a package, second look-up, `local` profile.
- Real use: not repeated in this round. The `REUSED` run of the first review stands for the look-up, which did not change.
- Regenerated artifacts: none. Flakes: none.
- Deviations: full check left to this review: accepted, it is the run above.
- Open: none
