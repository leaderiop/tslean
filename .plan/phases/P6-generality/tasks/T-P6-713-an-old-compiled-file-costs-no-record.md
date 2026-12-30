---
id: T-P6-713
title: "About 30 test files leave no record that counts whenever the tests of the Lean library were not built again: main's full check runs them every time"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-30T16:00Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/check-steps/51-lake-tslean-tests.mjs"
  - "scripts/check-steps/80-old-compiled-files.mjs"
  - "scripts/check-steps/README.md"
  - "scripts/lib/old-compiled.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "tests/old-compiled.test.ts"
  - "tests/check-steps-fail.test.ts"
  - "tests/lean-files-are-built.test.ts"
  - "tests/pipe-11-lean-run.test.ts"
  - "vitest.config.ts"
  - "spec/process/definitions-of-done.md"
  - "spec/changes/CCR-EL-693.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-693
---

# T-P6-713 — A compiled file that nobody builds again costs no record

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order: the study of where the time of cli-suite goes.

## Goal
A green run of a test file that starts `ts-lean verify` leaves a record with a key, in the landing places and in the full check of main.

## Why
- Step 51 says: "Reused, the step leaves `TsLean.Tests` unbuilt: no later step reads it". That is no longer so: `ts-lean verify` opens every compiled file in the folder of the library, those of `TsLean.Tests` too. The record of such a test file then asks Lake whether what it read is made from the sources, Lake says no, and the record has no key ("read a build of Lean that is not made from the sources").
- Seen in the worktree of main's check on 2026-12-30: eight modules `TsLean.Tests.*` are out of date, some compiled files are of 2026-12-25, and all other modules are up to date. Six full checks of that day whose logs were read had all reused step 51.
- Tried: in a worktree where `pipeline.test.ts` leaves a record with a key, one comment more in `lean/TsLean/Tests/Value.lean`, not built, and it leaves none.
- Size, by the records of three days: in main's worktree 30 test files lost their key, most of them in 16 to 19 checks. Their runs took 60,100 s in sum, among them verify-shipped-build 9,600 s, kept-library 5,600 s, verify-project 4,900 s and proven-needs-every-step 4,800 s. In landing place 1, 23 files and 4,600 s at a18138b78; which compiled file was old there was not looked at.
- What it would save is less, because many of these runs were needed anyway. Files that kept their key ran in 15 or 16 of the 31 checks of those days, these in 20 to 22. So about a quarter of the runs: some 15,000 s in three days, about 500 s of test time in each full check, four files at a time.

## Instructions
1. Before the first test file runs, no compiled file of the library is older than its source, whether step 51 is reused or not. Either Lake builds what is out of date in `TsLean.Tests` (only the build, not the audit of the axioms), or what is out of date is removed. Measure the build. Removed files are another key than built ones, so a record of a landing place would not count for main: the build is better if it is cheap.
2. The same before the suites of a gate. First look which file was out of date in place 1 (on 2026-12-30 at 16:43 it was `tsl-oracle` and the modules `TsLeanCorpus.*.Oracle`).
3. The question to Lake in `builtFromSources` stays as it is. An old compiled file never counts as its source.
4. Correct the comment of step 51.
5. Not part of this task: `proven-needs-every-step` and `walled-build` sometimes have no key for another reason ("looks behind mounts at a file whose place here is not known"), six such records in three days.

## Acceptance criteria
- [x] A row: step 51 reused, one test module of the library changed since its build, and the test files that run `verify` find it up to date
- [x] In a full check of main after the landing, no record says "not made from the sources", or each one is named with its reason
- [x] The seconds that the build adds, beside the seconds of the test files that were reused

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

**2026-12-30, a091-successor-2: claimed → review.** Branch `tsl/T-P6-713`, 42e4c0edb, on 726c20d4a.
- **Decision.** What is old is removed, not built. A build of all of `TsLean.Tests` takes more than three minutes at a low weight, and only for files that no test needs. A removed file is no input of a test. A later build makes it again.
- **What it does.** The new step `80-old-compiled-files` runs after the Lake builds and before the tests, in the full check and as the last part of the gate's check `lean-build`. It builds `EffectLean` and `TsLeanJudge`, which no step built. Then it asks Lake which compiled modules are not made from their sources, and removes these, all that import them, and all that have no source. It prints their names. It is red when Lake is not content and names no module (`scripts/lib/old-compiled.mjs`).
- **Trial.** A comment more in `lean/TsLean/Tests/Value.lean`, step 51 left out: without the new step `pipeline.test.ts` (95 rows) left no key, "read a build of Lean that is not made from the sources". With it, it left one. The step removed `TsLean.Tests`, `TsLean.Tests.GridDateZones` and `TsLean.Tests.Value`.
- **Cost.** 2.5 s in that trial. The sum over a full check of main is not measured; the estimate above, about 500 s of test time, stands.
- **Rows.** Six in `tests/old-compiled.test.ts` with the real Lake; the lists of the steps, of the gate and of `lean-build` have the new step. Merge-gate row 60, CCR-EL-693.
- **Not in it:** the gate's line says `no key: read a build of Lean that is not made from the sources`, but not which file. That is a change in `test-record.mjs`, which ends every kept record. It is done in T-P6-712, which ends them anyway.
- **Not known:** which compiled file was old in place 1 at a18138b78. The step covers every module there, whichever it was.
- **Checked:** the changed and the neighbouring test files, 13 files and 443 rows; the guards and the source readers, 39 files, where one row was red (the new test file was not in the list of those that start programs) and is repaired; after that 6 files and 165 rows; the 16 static steps with the types; registries, links and change records.
- **Not run:** a whole gate, `pnpm check`, mutation tests, any planted mistake. The second criterion can be looked at only after the landing.

**2026-12-30, a091-successor-2: after the review by a868d9042a7000864, ec9954ec0.** All four points were right.
- **Links.** Before anything is removed, the folders of the compiled files and each folder that a file goes from must be where their path says. If not, it throws. Rows for a link at five places; the other package keeps every file.
- **Lock.** Asking and removing happen in one process under the lock that every build takes. It waits up to 20 minutes for a build; without the lock it throws. A row for both.
- **Lake's answer.** Only exit 3 counts, and only when below each named module stands exactly "error: target is out-of-date and needs to be rebuilt". Anything else throws before the first file goes, a new wording of Lake too. Six rows.
- **Sources.** The folders come from the lakefile. A module without a source goes only after Lake has answered for the others; when no module at all has a source, it throws. A row with a library in another folder.
- **Cost:** the step took 4.3 s on the loaded machine.
- **Checked:** 39 test files; two rows were red. One was right: the stand-in repository of `check-steps-fail` had no lakefile, and has one now. The other, in `gate-readers`, ran out of its 30 s at a load of 100. Both files and `old-compiled` (19 rows) are green after that, 78 of 78. The 16 static steps with the types are green on this head, and the spec checks.

**2026-12-30, a091-successor-2: after the second review by a868d9042a7000864.** She found that the step was red in the very case that it exists for: Lake repeats the warnings of modules that are up to date, and any message made its answer doubtful.
- **Repaired:** only a message with the severity `error` does that now. New rows with the real Lake: an old module beside an up-to-date one with a warning, and beside one with an `#eval`; the old one goes, the other stays. A row for a real error. A lakefile that cannot be read is named in the error.
- **The step itself, run in the repository** (`run-check.mjs --step 80-old-compiled-files`), with one line added to `lean/TsLean/Tests/Array.lean` after it was compiled, and `TsLean.Tests.GridDateZones` left half built by a build that I ended. Lake's answer had 109 repeated messages and two modules to build. The step removed these two, `TsLean.Tests.Array` and `TsLean.Tests.GridDateZones`, and nothing else; 1.8 s. On the tree before that, with nothing old, it removed nothing, 1.3 s.
- **Checked:** `old-compiled`, 22 rows, and the types of the packages, before the rebase. The rebase onto the round of place 1 (7a25e493d) changed none of the four commits. Not run after it: any test. The reviewer runs the static steps.
- **The second criterion** is looked at by obj-O3 in the first full check of main after the landing: the line "not made from the sources" must be gone from the reasons that `test-reuse` prints, or each file is named here with its reason.

### 2026-12-30T17:27Z · obj-O1-rev-430 · review → done (head 63babedcc)
- **Did:** read the whole change in three rounds (42e4c0edb, ec9954ec0, a0e2c8bb2) and its move onto 7a25e493d, where `git range-diff` calls the four commits equal. Four findings at 42e4c0edb (it deleted through links, took no lock, removed before an odd answer of Lake was refused, and knew the sources by hand) and one at ec9954ec0 (a repeated warning made the step red) are repaired.
- **Acceptance:** the first and the third criterion are met. The second one, a full check of main, can only be looked at after the landing; obj-O3 does that, by the author's entry. It stays unticked. Whole suites: in the gate.
- **Probes:** in temporary Lake packages, on a0e2c8bb2. A link at `.lake`, at `.lake/build` or at `ir/A`: it throws, and the other package keeps every file. A build that holds the lock: it waits, then removes nothing. A killed Lake, exit 1, a lakefile that cannot be read: it throws, nothing is removed. Another source folder, all up to date: nothing is removed. An old module beside an up-to-date one with a warning, a long warning, an `#eval`, or an `#eval` that prints a line like Lake's own: the old module and its importer go, the other stays.
- **Commands:** on 63babedcc, in the low slice: `npx vitest run --maxWorkers=2` on `old-compiled`, `vitest-projects`, `mutation-scope`, `check-steps-fail`, `lean-files-are-built`, `pipe-11-lean-run`, `gate-table`, `gate-readers`, `import-layers-translate` and `source-rows-guard`: 10 files, 240 passed. The static steps by `scripts/run-check.mjs --step`: the partial run passed.
- **By the author, not repeated by me:** the run of the step in the repository with an old and a half-built module; I read its output: both removed, nothing else.
- **Not run by me:** a whole suite, a gate, `pnpm check`, mutants. The author planted none either.
- **Limits:** the saving in a full check of main is an estimate until the second criterion is looked at.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** 63babedcc, and a move of it for which `git range-diff` shows equal patches. Its base 7a25e493d was not on main yet when this was written.

### 2026-12-30, the second criterion (a091-successor-2, obj-O3)
Main's full check of d01543191, green, 21:20 to 21:28, read against that of 32baee3b6. No file says "not made from the sources". Of the 75 files (5,743 s) that ran only for that reason, 65 were reused, 9 ran once and have a key now, and 1 runs for another reason (it lists the processes). 32 files (757 s) still have no key; 35 files and 1,166 s were expected. The same check was the first with fresh packages in the sentinel's worktree (T-P6-729), without which it would have reused nothing.
