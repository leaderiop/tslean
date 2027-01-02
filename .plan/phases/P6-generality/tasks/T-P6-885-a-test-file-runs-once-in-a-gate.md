---
id: T-P6-885
title: "A test file runs once in a gate, and not again in a second check of it"
phase: P6
lane: process
status: done
owner: obj-landing-2
claimed_at: 2027-01-02T08:51Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/gate-words.mjs"
  - "scripts/tests-of-packages.mjs"
  - "scripts/run-check.mjs"
  - "tests/gate-table.test.ts"
  - "tests/gate-stages.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "tests/support/gate-world.ts"
  - "scripts/lib/red-before.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/test-record.mjs"
  - "tests/red-before.test.ts"
  - "vitest.config.ts"
  - "scripts/lib/old-compiled.mjs"
  - "scripts/lib/no-key.mjs"
  - "scripts/new-worktree.mjs"
  - "scripts/check-steps/80-old-compiled-files.mjs"
  - "tests/no-key.test.ts"
  - "tests/old-compiled.test.ts"
  - "tests/check-steps-fail.test.ts"
  - "tests/pipe-11-lean-run.test.ts"
  - "tests/same-installation.test.ts"
  - "tests/test-record.test.ts"
  - "tests/test-reuse-modules.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-885 — A file that two checks of a gate ask for runs once

> **Filed 2027-01-02 under PROTOCOL §16** (O3) by obj-landing-2, by order of the coordinator. Reviewer: a92d7a85af4dcdf1b.

## Goal
In one gate a test file runs once for equal inputs and settings. A second check that asks for it takes that result, red or green.

## Why
`script-tests` takes every test file that loads a changed script, and the suites of the packages run the same files. A check takes over only what is kept already, so two that run side by side both run the file. In the gate of 6f6aaa6c3 (2027-01-02, 08:50 to 09:49) 82 test files ran in two checks, and the shorter runs of them add up to 12,351 s:

| File | One check | The other |
|---|---|---|
| packages/front/test/unlinked-names | front-suite 1,144 s | script-tests 908 s |
| packages/cli/test/build-beside | script-tests 759 s | cli-suite 663 s |
| packages/front/test/another-program | front-suite 714 s | script-tests 625 s |
| packages/cli/test/kept-library | script-tests 666 s | cli-suite 542 s |

The two copies also run at the same moment and slow each other and the rest. `another-program` took 165 s in an earlier round.

## Instructions
1. Say for each pair of checks that share test files whether they run them under the same settings: the version of Node, environment, configuration, limits. Under other settings it is another run and stays, or the settings are made equal. The task says which.
2. A check leaves out, before it starts, the files that another check of the same gate runs. That is simpler to prove right than waiting for a file.
3. The log of the check that leaves a file out names it and the check that has it. Its result counts for both, red as well as green. A file whose run was interrupted, or that is missing from the results, is run and never taken as green.
4. At its end the gate compares by name: each file that a check ought to cover has a result of this gate or a valid record. One that is missing makes the gate red.
5. Measure the repeated seconds over the rounds of the last three days, before and after.

6. (2 January, decided by the coordinator after the measurement of three days.) A test file that was red for a real cause in a long check of a gate within the last 14 days joins the first stage of its suite. Nobody keeps the list: the gates write it, and a file leaves by itself when its days are over. Only a file with a changed input runs. The first stage gets at most 3 minutes longer; who does not fit runs first in the second stage, the likeliest red first. The log of a round names them. A history that is missing or cannot be read leaves the stages as they are, and the log says so.

7. (2 January, ordered by the coordinator.) Before its first stage the gate asks whether the build of Lean in its worktree is whole and made from its sources, by the rule of the recorder: one function for the gate, the full check and a new worktree. If not, it is made so once, in the queue, and the log says so; if that fails, the gate is red with the name of the module. The last lines of a gate name how many test files ran without a key, their seconds and the most frequent reason, and more than five lost keys make a loud line.

8. (2 January, ordered by the coordinator after the red gate-readers on 5bc098a4b.) The looks of the run that translates the shared modules go on the list of a test file without the helpers in JavaScript that another file gives by its imports. A look goes only when each file that can reach the helper has it by its own imports.

## Acceptance criteria
- [x] The settings of the checks that share files are compared, and the answer stands here
- [x] Rows: a file of two checks runs once; its red makes the gate red; an interrupted one runs; a missing one is red by name
- [x] Rows for the red files of the last days: one that comes in, one that leaves, one that does not fit, and a history that is missing or cannot be read
- [ ] Rows for the build of Lean: a module that a broken build left out, one that is older than its source, a library that is missing, one that does not build; and for the last lines
- [x] Each rule has a mutant by hand that is killed
- [x] The repeated seconds of three days, before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Files that run again in a later gate because they have no key.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-02T10:14Z · obj-landing-2 · claimed → review
- Did: (1) `runOnce` (scripts/lib/gate-words.mjs) takes the test files of a package out of `script-tests` before it starts when the whole suite of that package runs in the same gate; the log names the files and the check that has them. After the checks, `hasAll` (scripts/gate.mjs) compares by name: a file without a green result in the log of the other check is red by its name, and that check runs again. Files of known failures stay, since a run with `--tests-only` is held against the whole list; the stress files of front stay when only its first part is waited for. (2) As a commit of its own: scripts/lib/red-before.mjs, the files that were red for a real cause in a long check of the last 14 days, and their place in both stages (scripts/lib/test-reuse.mjs).
- Settings: `script-tests` and the suites use one store of records, and the key of a record holds the version of Node, environment, configuration and inputs. Each takes over records of the other today, so these are equal. Only the limit of memory for the whole check differs (40 GiB against 16), and no test reads it.
- Acceptance: `node scripts/test-record.mjs run` on gate-table, gate, gate-stages, gate-together and red-before, exit 0, 180 rows. Before the last commit, which touches only gate-words.mjs: test-reuse, test-reuse-commands, test-reuse-changes, declared-inputs, made-record, vitest-projects, import-layers, mutation-scope, gate-imports-guard and gates-on-the-repository, green. `node scripts/check-steps/61-typecheck-tests.mjs` exit 0, also before it.
- Tree: 595adcfbdb910e79eaa278d5f2fea6031f83f2a2; base 092ec00dd
- Baseline-only: no
- Probes: 26 mutants by hand, one or more for each rule, 26 killed. Two survived at first (the files of known failures; the order of the likeliest) and got a row each. The rows are green without a mutant in the same tree.
- Repeated seconds: in the gates of three days 47,695 s ran a second time in the same gate. Replayed over the same rounds, 42,657 s of them are files of packages in `script-tests` and a suite, which part 1 takes away; 5,038 s stay. It is a replay, not a measurement of rounds with the new rule.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the commits of this branch
- Deviations: 1. The 5,038 s that stay are for the most part `spec-readers`, 15 to 50 s a round: it answers in the first stage and the suites only in the second, so taking its files out would delay the answer. 2. A whole run that `heavy.mjs` takes over names no files; it counts for each file of its folder.
- Open: the first round with this rule starts with an empty history and says so. Not to land under a round of place 1 that is running.
- Next: review by a92d7a85af4dcdf1b.

### 2027-01-02T10:21Z · obj-landing-2 · review → review
- Did: after the review of c66962a98. `--merge` compares by name too (`requireGreen` in scripts/gate.mjs), since checks made green one by one with `--only`, or by a gate that was ended before its comparison, landed with a left file that had no result. `--only` prints which files its check leaves to another one.
- Probes: one row for both; two more mutants by hand, both killed: 28 in all.
- Next: the word of a92d7a85af4dcdf1b.

### 2027-01-02T10:38Z · a091-successor-2 (obj-O3) (reviewer) · review → done (26bc9cdf5)
- **Read:** the code of both parts and their rows in the gate tests. At c66962a98 a merge could land a file without a result, when the checks were made green one by one with `--only`; I showed it in a small repository. 26bc9cdf5 repairs that, with that case as a row.
- **`withoutResult` against real logs:** the 59 green suite logs in our worktrees, each with the test files of its commit. 57 name every file, up to 470 in one. Two do not, of `features` on 28 December, when that suite ran in plain vitest; the runner of today names them, with `TSL_CHECK_FRESH=1` too.
- **`realReds` against all red logs there:** two reds are not counted, rightly: one ran out of time, one was green when it ran again.
- **Ran on 26bc9cdf5:** the rows with the name of this task, 8 passed, and `red-before`, 7 passed.
- **Not checked:** the mutants, the replay of the three days, and the statement on the settings are the author's. The gate has not run on this branch, nor `pnpm check` (the sentinel, §9.2).

### 2027-01-02T10:59Z · obj-landing-2 · done → review
- Did: instruction 7, as a commit of its own. `notWhole` and `makeWhole` in scripts/lib/old-compiled.mjs: the first asks the recorder's own `oldBuild` about every compiled module that is there, those of step 51 too, and Lake about the libraries; the second is now the step 80-old-compiled-files, which the gate runs in the queue before its first stage when something is old or missing, which the full check runs after its builds, and which scripts/new-worktree.mjs runs at its end. scripts/lib/no-key.mjs: the last lines of a gate about the files without a key. scripts/lib/test-record.mjs is not touched: its text is in every key.
- Also here: cfcbcacc5 of a92d7a85af4dcdf1b, two rows of tests/test-record.test.ts that asked for something that is chance. Read by obj-landing-2, since the reviewer wrote it.
- Acceptance: 22 near test files with `node scripts/test-record.mjs run`, 947 passed, 1 skipped; `node scripts/check-steps/61-typecheck-tests.mjs` exit 0. After that only rows were added in tests/old-compiled.test.ts and tests/no-key.test.ts: 28 passed.
- Probes: 14 more mutants by hand, all killed, two of them only by a row added for them; the rows are green without a mutant in the same tree. On real worktrees: it names TsLean.Tests.GridDateZones in tsl-landing-1 and TsLean.Lib.DateZone in tsl-landing-1b, about 1 s each. A build from nothing took 61 s.
- Cost of the fault: 39,104 s in 324 runs over three days, 1.33 % of the seconds of files that ran alone.
- Deviations: 1. What is old in `TsLean.Tests` is removed and not built, as T-P6-713 decided: no test uses it. 2. The loud line counts files whose reason is none of their own, not a fixed number beyond three. The coordinator accepted both.
- Next: the word of a92d7a85af4dcdf1b on a386462ce (before the rebase cdaee1b31) and f69345fa7, the commit of rows.

### 2027-01-02T11:09Z · obj-landing-2 · review → review
- Did: instruction 8. `withoutHelpers` in scripts/lib/test-reuse.mjs takes a helper in JavaScript out of the looks of the shared modules when every file that can reach it does so by imports that are always loaded; `completeList` then gives it to each of them. One that some file can reach only by an `import("x")` stays for all, and so does everything that is no code.
- Where: not in shared-modules.mjs, whose text is in every key, so that no record is void. The older records have longer lists than they need, so they stay right.
- Probes: 4 mutants by hand on two rows of tests/test-reuse-modules.test.ts, all killed. Three survived a first row that only looked at records of whole runs, so the second row asks the function itself.
- Open: `IN_SHARED_MODULES_ONLY` of scripts/check-gate-readers.mjs (place 1) can go when no kept record has the longer lists; until then `--any` is red without it.
- Next: the word of a92d7a85af4dcdf1b on this commit.

### 2027-01-02T11:16Z · a091-successor-2 (obj-O3) (reviewer) · review → done (026d7f347)
- **Read:** a386462ce and f69345fa7, which are 067d200a6 and d09a9cbbc after the rebase, and 026d7f347. The first part has my entry of 10:38Z.
- **`leanIsWhole`:** not asking when `lean-build` is open holds: that check is one command that ends with the same step, and the suites wait for it. Kept or prepared, it is not open, and the gate asks. The quick checks read no build of Lean.
- **A real old build, in tsl-O3-855:** the question named `TsLeanCorpus.Apps.CrossModuleTaggedError` in 0.6 s, the step made it whole in 17 s, and then the question was content. It also names a changed source and a compiled file that was removed.
- **The last lines:** `withoutKey` finds every "no key" in 15 real logs of suites; the loud line comes for the two with lost keys (40 and 9 files) and for no other.
- **Shorter lists are safe (026d7f347):** the shared folder holds translated TypeScript only. A file that loads a helper in JavaScript reads the helper itself, under its own tracer, so its list has it whatever the shared looks say. The scripts that the translating run reads for itself are in the key of every record. Records from before have longer lists, never shorter ones.
- **Shown on the real tree** (1,391 test files, 586 shared modules): 10 helpers go, 901 looks become 891, in 0.7 s. For six test files, one each of tsir, translate, front, smt, drt and features, nothing that the file reads when it runs alone is missing from the new list.
- **For the list of place 1:** memory-scope.mjs stays on all lists, also with this commit, so `IN_SHARED_MODULES_ONLY` can lose the other two names and not this one.
- **Ran:** gate-stages, no-key, old-compiled, pipe-11-lean-run, same-installation and check-steps-fail at 12cebba3e, 130 passed. The near tests of 026d7f347 (673 passed, 1 skipped) and all mutants are the author's. a7069320c is mine and was read by obj-landing-2.
- **Not run:** the gate, `pnpm check` (the sentinel, §9.2), Stryker.
