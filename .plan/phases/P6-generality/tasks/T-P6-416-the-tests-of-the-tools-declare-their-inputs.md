---
id: T-P6-416
title: "The tests of our own tools start whole checks and can have no key, so they run in every check: each declares what it needs, and every run that gives a key proves the declaration"
phase: P6
lane: process
status: review
owner: obj-O3-375
claimed_at: 2026-12-27T19:23Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - ".reports/tsl/ci/README.md"
  - "scripts/lib/check-profile.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/test-record-trace.c"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/test-record.mjs"
  - "tests/declared-inputs.test.ts"
  - "tests/drt-mutation-post-state.test.ts"
  - "tests/drt-mutation-real-runs.test.ts"
  - "tests/gates-on-the-repository.test.ts"
  - "tests/hand-mutants-answers.test.ts"
  - "tests/hand-mutants-file.test.ts"
  - "tests/hand-mutants.test.ts"
  - "tests/run-check.test.ts"
  - "tests/support/drt-mutation-roots.ts"
  - "tests/support/hand-mutants-repository.ts"
  - "tests/test-record.test.ts"
  - "tests/test-reuse-answers.test.ts"
  - "tests/test-reuse-changes.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "tests/test-reuse-during.test.ts"
  - "tests/test-reuse.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-416 — The tests of the tools declare their inputs

> **Filed 2026-12-27T19:23Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order. It carries on T-P6-409.

## Goal
A test file of our own tools runs only when something it needs has changed. No declaration is believed: the run that gives a key proves it.

## Why
These files start checks, queues and tracers, so the tracer finds a reason against a key each time. They took about 400 s of processor time in every check.

## Read first
- `scripts/lib/test-record.mjs` (`readLog`, `measure`), `scripts/lib/test-reuse.mjs`, T-P6-409.

## Instructions
1. A file that can be traced keeps the list of the tracer and waives named reasons only. A file that starts the tracer declares a list by hand.
2. A list written by hand gives a key only for a run in which everything outside it is spoiled, and, after a change of the list or of the test, for a second one in which it is not there.
3. A change of the declarations ends no record of another file.
4. In commits of their own, because they end every record once: the two reviewed commits of `tsl/T-P6-409-key-reviewed`.

## Acceptance criteria
- [x] Rows that leave something out of a declaration: a file, a file that only has to be there, the names of a folder, git, what Lean built; each gives no key
- [x] Mutants made by hand are killed
- [ ] Processor seconds of the declared files before and after, for a change none of them can see
- [ ] It lands shortly before the daily run of main, announced to the coordinator
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T20:45Z — obj-O3-375 — claimed → review
- **Did:** `scripts/lib/declared-inputs.mjs` declares 13 test files. Six keep the list of the tracer and waive named reasons. Seven start the tracer themselves and have a list by hand: such a file gets a key only from a run in which every file outside the list is spoiled, each folder outside it has a name too many, git is another repository and nothing is built; when the test or the declarations changed, also from a second run in which nothing outside the list is there.
- **Joined with T-P6-417:** the reason against a key now ends with its inputs, and the key of a declared file names the text of `declared-inputs.mjs`, so the check of its own that this task had for that is gone.
- **Split:** `tests/hand-mutants.test.ts` is three files with the same 35 rows and a support file. Under the tracer one file took 214 s in the check of 6dc6873ef; the three took 50 to 69 s each, side by side, at a load near 100. The tracer follows all processes in one thread, so rows that run side by side wait for one another there.
- **Reuse:** all 13 files got a key. With a comment added to `packages/translate/src/program.ts`, 11 are reused and 2 run (`pipe-12-lean-scripts`, `test-reuse-answers`), which do read the translator. Run time, not processor time, as recorded at a load of 50 to 110: 668 s for all, 29 s for the two. I did not measure processor seconds, so that criterion is open.
- **Tests:** declared-inputs (14 rows), all parts of test-reuse, test-record, gates-on-the-repository, vitest-projects, longest-first-order, test-tree-purity, spread-calls, feature-runners: 332 passed. Typecheck of the packages, front hygiene and the Lean seam are green. The whole check was not run.
- **Mutants:** 17 made by hand before the join with T-P6-417: 16 killed, one alive. The one alive let a declaration that was refused count as half proved the next time; it has a row now and is killed. The mutant of the key was made again after the join and is killed; the others were not.
- **What nobody sees:** a file outside the list whose content the test needs, if the test gives the same green answer with it, with a spoiled one and without it. The load, the disk and the clock are waived by judgement, named in the file; for a list by hand without a shifted date only the age of a record (3 days) bounds what a date can change.
- **Not declared:** gate, run-check, suite-record, check-slots, check-plan, and others that ask git about the whole repository or read all tests. They run each time an input changes. Their wide rows would have to move out first.
- **Landing:** the two commits of T-P6-409 under this one end every record once.
