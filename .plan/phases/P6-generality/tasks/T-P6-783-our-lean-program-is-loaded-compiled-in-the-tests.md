---
id: T-P6-783
title: "Tests and the check of the recorded scenarios read our Lean program as text where the compiled one is there"
phase: P6
lane: process
status: done
owner: obj-O7
claimed_at: 2026-12-31T12:35Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/support/compiled-files.ts"
  - "packages/cli/test/lean-compiled-refused.test.ts"
  - "packages/cli/test/lean-compiled-files.test.ts"
  - "packages/cli/test/every-name-has-an-owner.test.ts"
  - "packages/cli/test/library-takes-no-part.test.ts"
  - "scripts/lean-scenarios.mjs"
  - "packages/cli/src/lean/inspect.ts"
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/test/lean-judge-build.test.ts"
  - "packages/cli/test/fixtures/lean/introspection-failure.scenario.json"
  - "packages/cli/test/fixtures/lean/project-introspection-failure.scenario.json"
  - "scripts/check-steps/81-lean-scenarios.mjs"
  - "tests/step-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-783 — Our Lean program is read as text where the compiled one is there

> **Filed under PROTOCOL §16** (O7), by the coordinator's order of 2026-12-31.

## Goal
Every start of our Lean program in tests and scripts loads the program as the repository compiled it, unless the text is what the row is about.

## Why
The program that audits (`lean/TsLeanJudge.lean`, T-P6-614) is loaded in compiled form only when the caller says which repository has it. Without that Lean reads about 2,000 lines of text again at each start. In `lean-compiled-refused` one start took 13 to 17 s; in `library-takes-no-part`, which names the repository, 4 to 7 s.

## Scope
1. `compiled-files.ts`, the helper of `lean-compiled-refused` and `lean-compiled-files`, does not name it.
2. `every-name-has-an-owner` asks Lean twice without it.
3. `scripts/lean-scenarios.mjs`, check-step 81, asks for all its scenarios without it.
4. Not changed: the runs that trust the code of a proof library, where `verify` believes no compiled file, and the row of `verdict` that compares the two forms.
5. The line of an error, by the coordinator's decision after the first run of step 81 with the compiled program. The two forms gave another line for the same error: 2270 with the text of our program before it, 3 with the compiled one. `packages/cli/src/lean` now counts from the first line of the program itself in both. **The output of the text form changes by that**: an error in the program that was on line 2270 is on line 1, and one in the part before the program is given by the name of that part, with its line there. The audit prints these lines when it does not complete.

## Acceptance criteria
- [x] Each start of our program in `packages`, `features`, `tests` and `scripts` was looked at, and those that keep the text are named with the reason.
- [x] Processor time before and after, measured in the same way.
- [x] A place that goes back to the text is red.
- [x] The recordings of the scenarios do not change, except `result.diagnostics[0].line` of three calls in `introspection-failure` and `project-introspection-failure`.
- [x] The same failing program gives the same diagnostic in both forms; an error before the program is recognisable as such, with no wrong or negative line; the audit prints the line of the program itself.
- [x] The starts of our program counted before and after.

### 2026-12-31T13:59Z · obj-O7 · claimed → review
Branch `tsl/O7-judge-compiled`, worktree `/home/yopu/Project/Perso/tsl-T-P6-763`. Two commits: the line, with the two recordings; then the tests and step 81.

**The line.** `programFile` in `inspect.ts` writes the file that Lean reads and tells its diagnostics of the program itself, so what is put before the program and what is taken off the line come from one text. `toolchain.ts` calls it where the answer is read. A line of the part before the program keeps its number and gets the name of that part: `<name>/TsLeanJudge.lean` for the text of the library, `<name>/<file> (imports)` for the two import lines of the compiled form. **The output of the text form changes by that**: 2270 is now 1. In the compiled form it was 3 and is 1 too.
Rows in `lean-judge-build`, with a small library in the place of ours: the same failing program in both forms; an error before the program in each form; the audit that prints the line. With the counting taken out all three are red; with `>=` for `>` the second is.

**The recordings.** Three numbers changed, `result.diagnostics[0].line` of call 1 in `introspection-failure` and of calls 2 and 3 in `project-introspection-failure`, each 2270 to 1; no other byte. Step 81 with the text form finds all 12 scenarios equal to the same recordings, so the two forms agree in every recorded answer.

**Starts of our program, counted by the commands that the tests start** (all / of these loaded in compiled form):
| | before | after |
|---|---|---|
| lean-compiled-refused | 6 / 0 | 6 / 6 |
| lean-compiled-files | 11 / 2 | 11 / 7 |
| every-name-has-an-owner | 4 / 2 | 4 / 4 |
| step 81 | 23 / 0 | 23 / 23 |

**Processor time, user + sys** (load 54 to 114, one run each). lean-compiled-refused 94 s and 91 s before, 31 s and 41 s after. Step 81 476 s before (539 s with the planted text form), 313 s after. For lean-compiled-files (264 s and 187 s before, 174 s and 198 s after) and every-name-has-an-owner (214 s and 155 s before, 134 s and 146 s after) the runs differ among themselves by more than the gain, so there I claim the starts and no seconds.

**A place that goes back to the text is red**, each shown once: `nothing altered` and the wall row without `repository` in the helper; `every-name-has-an-owner` and 10 of the 12 scenarios (the two others do not start our program) without `withCompiledJudge`. The new expectation in `library-takes-no-part`, whose helper named the repository already (41 of 41 loaded), was not shown red.

**Looked at and left on the text, with the reason.** The four starts of the row without a wall in `lean-compiled-files`, and other runs with `--trust-proof-build`: such a run believes no compiled file, and the row now expects `text`. The row of `verdict` that compares the two forms.
Already compiled: `axiom-audit`, `verify-matcher-deps`, `check-lean-axioms.mjs`, `verdict`. No real Lean: `lean-audit`, `pipeline`, `module-isolation`, `compiled-fixpoint`. The whole command, or a copy of the repository with its compiled files: the wall tests, `kept-library`, `walled-build-without`, the features, the census and generality scripts. The oracle builds of drt and `dates`/`libraries-against-node` start other programs; `gen-judge` builds this one.

**Run on c9859a9a9** (main 2588cef95): 11 test files, 431 tests passed, all five changed test files and `verdict`, `axiom-audit`, `lean-toolchain`, `lean-audit`, `lean-scenarios`, `check-steps-empty` among them; step 81, 12 equal; types, test types, the seam check, and the gate parts static-steps and source-readers green. Not run: the whole cli suite.

### 2026-12-31T14:26Z · obj-O1-rev-430 · review → done (head 172bef423)
- **Verdict:** approved after one repair: step 81 names `lean/TsLeanJudge.lean` among its inputs now, because its result depends on the compiled program since this change. Before, a recorded green result would have been used again although that file had changed.
- **The line of an error:** I ran one failing program with our real library before it, as text and compiled, each with and without the wall: the same five errors with the same file, line and column in all four. The library's text ends with a line end, so no line belongs to both parts. A name for the part before the program hurts no reader of `file` that I found: the scenarios keep a name that begins with `<`, the audit prints it, and `locate.ts` reads messages of the Lake build.
- **The starts left on the text:** read, and the reasons hold.
- **Shown red, what the author had not shown:** without the repository in its helper, a row of `library-takes-no-part` is red ("expected 'text' to be 'compiled'").
- **Run by me, each file alone through `low.mjs`, all green.** On 172bef423: `step-record` 150, `check-steps-empty` 11, step 81 (12 scenarios equal), the gate parts `guards`, `static-steps` and `source-readers`. On 942e33651, which has the same code but for step 81 and the table of `step-record`: `lean-judge-build` 17, `library-takes-no-part` 19, `lean-compiled-refused` 10, `lean-compiled-files` 4, `every-name-has-an-owner` 3, `axiom-audit` 29, `lean-audit` 59, `verdict` 75.
- **Not run:** `pnpm check` (the sentinel, PROTOCOL §9.2). Whole suites, `cli` and `script-tests`: in the gate.

### 2026-12-31T20:06Z · a091-successor-2 · note: the seconds before and after, out of the records
| what | before | after |
|---|---|---|
| check step 81 | 91 to 227 s (ten runs) | 103 and 77 s |
| lean-compiled-files | 328 to 589 s | 239 and 165 s |
| lean-compiled-refused | 86 to 195 s | 92 s |
| every-name-has-an-owner | 174 to 209 s | 160 and 279 s |
| library-takes-no-part | about 400 s | about 400 s |

- Only `lean-compiled-files` is clearly shorter. The other runs lie within what the load of the machine does, or do not change.
