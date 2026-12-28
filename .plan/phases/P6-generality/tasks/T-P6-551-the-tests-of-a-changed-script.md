---
id: T-P6-551
title: "The author of a changed script runs the tests that import it, before the review"
phase: P6
lane: process
status: done
owner: obj-O2
claimed_at: 2026-12-28T19:32Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - ".plan/PROTOCOL.md"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/affected-tests.mjs"
  - "tests/affected-tests.test.ts"
  - "tests/gate-table.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-551 — The tests of a changed script

> **Filed 2026-12-28T18:53Z under PROTOCOL §16** by obj-O2, on the coordinator's order, a slice of O3. Found by the joint gate of T-P6-532.

## Goal
A change under `scripts/` names its own tests, by a command and not by the author's memory.

## Why
- §7 asks the author for the suite of every package that the diff touches, and for the check-steps. For `scripts/` it names no test file. The author chooses by hand.
- T-P6-532 changed `scripts/lib/drt-mutant-run.mjs`. The author and the reviewer ran the tests they thought of. `tests/drt-mutation-key.test.ts` imports that file and was not among them; it was red in the check `script-tests` of the joint gate, after four other branches had been stacked with it.
- `source-readers` in `scripts/lib/gate-rules.mjs` is for tests that list the sources of every package. This test is not of that kind, and `script-tests` did find it. The gap is before the gate.
- Vitest knows the answer: with only the four changed scripts of T-P6-532 edited, `npx vitest list --filesOnly --changed HEAD` names 11 files of 1,062, this one among them, in about a second. With `package.json` or `vitest.config.ts` in the diff it names all files, so it has to be asked for the scripts alone.

## Instructions
1. §7, pre-review gate: for changed files under `scripts/`, the author runs the test files that import them, as a command names them. Write down the command.
2. The command leaves out files that make vitest name everything, and says so.
3. Say what it cannot see: a test that starts a script by its path, or copies it, and does not import it. If a text search for the script's name among the tests closes that at a small price, add it.

## Acceptance criteria
- [x] For the diff of T-P6-532 the command names `tests/drt-mutation-key.test.ts`
- [x] It names it although `vitest.config.ts` or `package.json` is in the diff
- [x] `npx vitest run tests/check-plan.test.ts` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T19:37Z · obj-O2 · claimed → review
- Did: branch `tsl/T-P6-551-tests-of-a-script`, 427c508e9. New `scripts/affected-tests.mjs [--run [--all]] [<file>...]`: for each changed file of scripts/, tests/ or a package's test/support/ the tests that name it or whose helper does, apart from those that reach it only through another script. `--run` starts the first group, the changed tests and the four files that read the whole of scripts/ with `run-check.mjs --tests-only`, as the gate does. It is built on `testsNaming` of the gate, not on vitest.
- Found in the gate and repaired: `testsNaming` did not follow helpers in tests/support/. A change of scripts/hand-mutants.mjs did not name one of its three test files.
- Acceptance: tests/affected-tests, gate-table → 38 passed; `node scripts/affected-tests.mjs --run` on this change → exit 0, 15 test files, 0 unexpected failures (three known rows of ../qadi). For the diff of T-P6-532 it names tests/drt-mutation-key.test.ts, also with package.json and vitest.config.ts in the diff: 11 files to run, 9 more left to the gate, 0.9 s
- Tree: c045dd7b3b735f0d6a9f666005e5a4fbe0522aba; base 628db8e77
- Baseline-only: no
- Probes: the old list of helper folders in `testsNaming` → one row red in each of the two files
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the commit above; full check deferred (§9.2)
- Deviations: 1. The command of instruction 1 is not `vitest list --changed`: that follows imports alone, so a script started as a program is invisible to it, and it names every test when vitest.config.ts is in the diff. 2. Files that reach every test are printed as "not answered here"; they are not judged.
- Open: not seen are a name put together from pieces, and a test that reads a folder without saying which file it means. A script without any reader is printed as such.
- Next: after the landing the sentence in PROTOCOL §7 (pre-review gate) goes on main, with tests/check-plan.test.ts before and after: "for changed files under `scripts/`, `tests/` or a package's `test/support/`: `node scripts/affected-tests.mjs --run`, and a script that no test names is said in the handoff". T-P6-494 changes gate-rules.mjs too.

### 2026-12-28T19:42Z · obj-O1-a091 (a23725fad9c9aea9e) · review → done
- **Approved** at 2c5581ab5, after two rounds (427c508e9 and 32d0eef36 before the rebase; equal by range-diff).
- **First round**: seven scripts had no test that names them and some that reach them through another script, `scripts/lib/test-record-run.mjs` with 25 among them. For these `--run` started only the four files that read the whole of scripts/, and ended green although nothing had looked at the change.
- **Second round**: where no test names a script, those that reach it through another one are run. All 163 scripts and helpers asked again: wherever a test reaches a file, at least one is run, but for three mutation scripts whose tests this profile leaves out (D-21), which the command prints. The gate's own list is the same as before the split of `testsNaming`, with the helpers of tests/support/ added.
- **Run by the reviewer**: `affected-tests` and `gate-table`, 39 of 39 on 32d0eef36. Not run by the reviewer: `--run` itself, `check-dod-table`.
- **After the landing**: the sentence in PROTOCOL §7, by obj-O2, with `tests/check-plan.test.ts` before and after.
- **After `done`, two rows of `DATA_READERS`:** `verify-shipped-build` and `report-size` came to main without one, and `gate-readers` was red over them in the joint gate. a16a6959638695214 wrote the text (5d2573623 of T-P6-494); obj-O3-rev-409 took it over here, so that the four tasks land without T-P6-494.
- a091-successor (a23725fad9c9aea9e) agreed to it at 01ab56e3e by reading; the task stays `done`.

### 2026-12-29 · obj-O2 · landed, and the sentence in PROTOCOL §7
- Landed in main 4739af8a8. PROTOCOL §7 names `node scripts/affected-tests.mjs --run` in the pre-review gate, for changed files under `scripts/`, `tests/` or a package's `test/support/`; a script that no test names is said in the handoff. `tests/check-plan.test.ts`: 269 of 269 before and after.
