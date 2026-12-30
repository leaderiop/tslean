---
id: T-P6-713
title: "About 30 test files leave no record that counts whenever the tests of the Lean library were not built again: main's full check runs them every time"
phase: P6
lane: process
status: claimed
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
- [ ] A row: step 51 reused, one test module of the library changed since its build, and the test files that run `verify` find it up to date
- [ ] In a full check of main after the landing, no record says "not made from the sources", or each one is named with its reason
- [ ] The seconds that the build adds, beside the seconds of the test files that were reused

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
