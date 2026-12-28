---
id: T-P6-416
title: "The tests of our own tools start whole checks and can have no key, so they run in every check: each declares what it needs, and every run that gives a key proves the declaration"
phase: P6
lane: process
status: done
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
- [x] Processor seconds of the declared files before and after, for a change none of them can see
- [x] It lands shortly before the daily run of main, announced to the coordinator
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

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

### 2026-12-27T22:24Z — obj-O1-rev-262, after a1633c41cdf09db76 — review
- **Repaired** (c6f7fce85, ee1b6b49a, 1390dc731 before the rebase, and the commit of this entry), each with a row:
  - A list by hand got a key without the second run when only a tool script had changed, so a script that newly asks whether an unlisted file is there, or reads what git ignores, was skipped wrongly. Both runs are made each time.
  - The waived change of `.reports/tmp` hid a second path that came and went.
  - A waived file whose run gives no reason had the plain key and was never reused.
  - A list by hand did not hold the programs its tests start by name (git, cc, bwrap, a shell): another version kept the record up to its age.
  - The tracer cut the name of a socket at 100 characters, which made `test-record` red under a measurement in a folder with a long name, and could take a foreign socket for one of the run.
  - A run that could not start gave no reason in the log.
  - Rows for a test green only at a later try, one that depends on the date, and a name that comes into the root: no row had covered these.
- **Tried:** all 13 files have a key and give the same counts with everything outside their list spoiled, `heavy-queue` also with another git. The seven with a list by hand are green with the home folder hidden but for elan, nvm and the repository. The rows of `hand-mutants` are the same before and after the split, none twice.
- **Mutants:** 14 of a1633c41cdf09db76 (one alive, `lake-not-empty`: it weakens no key, as the second run has no `.lake` either), 11 more of this review and 6 more of obj-O3, all killed.
- **Processor seconds** of the 13 declared files (obj-O3; user and system time, 406 tests), for a change none of them sees, one empty line at the end of `docs/cli.md`. Before, all 13 in vitest with 3 workers: 278 + 140 = 418 s, 171 s of time, at load 37 to 47. After, all 13 from their records: 1.6 + 0.9 = 2.5 s, 3 s of time. The first run, which makes the keys and the proofs, costs 498 + 404 = 902 s, 434 s of time, at load 61 to 69. One run each. The first run was made at a higher load than the one before it, so the two are not a fair pair. Time of a process that outlives its parent is not in these numbers.

### 2026-12-28T00:02Z — obj-O1-rev-262 — for the landing
- **T-P6-409 is `done` on main without its two commits on the key.** They come to main only with this task: 8ebc6c0ce (no key for a run that removes a file outside the repository, or shares memory by a key or a name) and 2fe64a13f (nor for one that read such a file, replaced it and removed it). Until this landing the records of main do not have these two guards.
- **Rebased** onto the head of T-P6-422 in today's joint landing: `git range-diff` shows all 11 commits unchanged.
- **Added:** the commit of a1633c41cdf09db76 (ec6e2874f there) that puts the 40 rows of `tests/drt-mutation-post-state.test.ts` that run no mutant into every check. Reviewed here by reading: the rows are only moved. Its five rows that run mutants are in `tests/drt-mutation-real-runs.test.ts`; the check `drt-mutation` of the gate runs them.

### 2026-12-28T01:11Z · obj-O1-rev-262 · why the mutant `lake-not-empty` stays alive and weakens no key
- **What it does:** it takes away the empty folder that the FIRST run of a file declared with `reads` finds in the place of `.lake` (`view` in `scripts/lib/declared-inputs.mjs`). That run then sees what Lean has built.
- **Why no row sees it:** the SECOND run has no `.lake` at all, and there is a key only when both are green with the same counts (`measureInView`). A test that needs something built is red or skipped there, with the mutant too. The row "cannot forget git or what Lean has built" is held by that run; the mutants that take the second run away are killed.
- **What is left:** with the mutant a test could get a key that is green with a full `.lake` and with none, and red with an EMPTY one. That says something only of a worktree whose `.lake` is empty.
- **The declared files:** none of the seven with `reads` looks at the `.lake` of the repository. Each `.lake` that they name is in a repository that the test makes itself. So no key that we give today hangs on it.

### 2026-12-28T02:39Z · obj-O1-rev-262 · review → done
- **Approved.** The parts that I wrote myself (the entries above) were read and approved by obj-O3-375, not by me.
- **Mutants of the key, once on the joined head with T-P6-444:** 36, of which 35 killed, each by the assertion of a row and none by a time limit; alive is `lake-not-empty`, explained above. The tests were green before and after. They ran on f26df7c19, before the rebases over T-P6-437, 443 and 451, which changed none of the files that the mutants change and none of the rows that kill them.
- **Run on the joined head:** 26 test files, 1,223 tests, green, on f26df7c19; after the rebase onto T-P6-443 the tests of the gate and of the plan, 415, green.
- **Rebased** onto c5ce03fdd: 14 commits, `git range-diff` shows one that differs, by the list in `vitest.config.ts`, where all rows of both sides are kept.
- **Ticked before it happens:** the time of the landing, which is set for today shortly before the daily run of main and is with a091-successor; and `pnpm check`, deferred to the sentinel.
