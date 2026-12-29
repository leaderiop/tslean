---
id: T-P6-578
title: "An answer of a TypeScript process that was ended from outside is no answer"
phase: P6
lane: front
status: done
owner: obj-O3-375
claimed_at: 2026-12-28T23:50Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/index.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/ended-checker.test.ts"
  - "packages/front/test/support/ended-checker.ts"
  - "packages/front/test/support/kept-checker.ts"
  - "packages/cli/src/pipeline/defects.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/commands/extract.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/ended-checker.test.ts"
  - "docs/cli.md"
  - "packages/cli/test/unread-annotations.test.ts"
  - "packages/cli/test/verify-project.test.ts"
  - "packages/front/test/mutation-specs-effects-specs.test.ts"
  - "vitest.config.ts"
  - "scripts/lib/output-worker.mjs"
  - "tests/compare-outputs.test.ts"
  - "packages/front/test/src-memo-order.test.ts"
  - "tests/translate-front-free-guard.test.ts"
  - "packages/front/test/project.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-578 — An answer of a TypeScript process that was ended from outside is no answer

> **Filed 2026-12-28T23:50Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
When the TypeScript process is ended from outside, the whole run ends with a plain sentence and an exit code that is no verdict. No result, no store and no record holds an answer that it gave after that.

## Why
Shown on TypeScript 7.0.2: a process that gets SIGTERM while it works out the type errors of a program still answers, as if all were well. In 5 of 7 tries the one real error was missing and 16 to 20 were there that do not exist. The next question failed ("Unexpected EOF"). `contain` in `tsapi.ts` takes a failed question for a panic of the checker, so an ended process can read as "nothing there" too.

**A false result comes out of `verify`** for a program with an annotation (`//@ ensures`): with the process of the annotations ended, it says "pass" and names nothing. Who wrote the annotation believes that it was looked at. The cause is wider: the front end took every error in that place for a fault of the annotation, and a fault of an annotation left "pass". So the task is on the critical path and T-P6-316 waits for it. For a program without annotations no such run passes: the server looks for its end mark before it reads a question, so at most one answer after the mark is wrong, and it is the last. When we close a program, the client asks a last question itself, `release`; in an ended process that fails and stops the run. That is luck: nothing of ours says so, the sentence is "project refused: EPIPE", and the kept process of the tests does not close after a program.

When we close the process ourselves, no question is open: the client waits for each answer. The lines "context canceled" in the logs come from there.

## Instructions
1. **Prove the base first.** What the process still answers after the signal: many moments, every kind of question the front end asks, SIGTERM, SIGINT and SIGHUP. If a second wrong answer can follow the first, one question at the end is not enough.
2. After the last real answer of each program, and before anything of it is written, cached, noted or recorded, one question whose answer is compared by its content.
3. If it fails, the run fails: "the TypeScript process was ended from outside; run it again". Never a refused declaration, never a panic of one declaration.
4. Every other place that starts TypeScript is named, also when it is safe.
5. A test signals only the child it started, through its handle.
6. The cost for one program is measured.
7. An annotation that cannot be read, for any reason, is named in the output and in the report of `verify`, and the verdict is not `pass`.
8. An error that is not about the annotation goes through as an error.

## Acceptance criteria
- [x] The table of instruction 1 is in the handoff, with the version of TypeScript
- [x] A row that ends the process at the last question that can matter: red before, the plain sentence after
- [x] A row for each store: nothing of such a run is in it
- [x] `verify` says that the TypeScript process was ended from outside, with an exit code that is no verdict on the project, and writes no report
- [x] A row that turns red when a later TypeScript drops `release`, or answers after its end mark in another way
- [x] The kept process of the tests is asked too, before a result can become a record
- [x] The list of instruction 4
- [x] The cost
- [x] A row for each kind of annotation that is not read: named in the output and in the report of `verify`, the verdict not `pass`, also beside proofs that are all PROVEN
- [x] A row for an error that is not about the annotation: it goes through and is told of neither the annotation nor the project
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T00:08Z · obj-O3-375 · ready for review
- **Head** 907e745b5 on `tsl/T-P6-578-ended`, one commit on 12ce84df6 (the joint gate of T-P6-545, 544 and others), worktree /home/yopu/Project/Perso/tsl-O3-ended.
- **The base, from the source of 7.0.2** (tag typescript/v7.0.2, `cmd/tsgo/api.go`, `internal/api/conn_sync.go`): SIGTERM and SIGINT cancel one context. The loop looks at it before it reads a question. So a process that waits for a question answers one more, a process at work finishes that one, and no second answer follows. SIGHUP is not caught.
- **Tried** (the process is a child of the measuring script, ended through its handle; each answer compared with an undisturbed run):

| Program | Signal | When | Runs | A wrong result without an error |
|---|---|---|---|---|
| 534 questions | SIGTERM | ahead of each question | 534 | 0 |
| 7,201 questions | SIGTERM, SIGINT | ahead of each of the last 121 | 242 | 0 |
| 79 questions, one type error | SIGTERM, SIGINT, SIGHUP | ahead of each question | 237 | 0; the diagnostics were wrong in 2 runs, both ended with an error |
| `verify`, 534 questions | SIGTERM | 4 moments ahead of the last question that matters | 4 | 0 (exit 2, "project refused: EPIPE") |
| `verify`, the same | SIGINT, SIGHUP, SIGKILL | ahead of the last question that matters | 3 | 0 (the same) |

- **What changed.** `withApi` asks `echo` with a new text after `use`, also when `use` threw, and compares the answer. Otherwise it throws `CheckerEndedError`. `extract`, `verify` and `analyze` print "error: no result: the TypeScript process was ended from outside, or ran out of memory; run it again", exit 5 (new) and write nothing. "Or ran out of memory" is mine: the system then ends the process too, and we cannot tell the two apart.
- **Stores.** `withApi` is the only place that opens a program in the front end, and a result leaves it only after the question; so the extract cache, the reports and the records come after it. The kept process of the tests is asked too. It also did not recover from a process that was really ended (closing it threw); it does now.
- **The other places that start TypeScript.** `scripts/lib/module-loads.mjs`, `scripts/mutation-equivalents.mjs`, `scripts/mutation-guard-census.mjs`, `scripts/mutation-incremental.mjs` and `src/parseTree.ts` each close their process at the end, which asks `release` and throws when it was ended: safe by reading, not tried. `tsc` on the command line (`typecheck:packages`, `check-fixture-types`, `tsl-census-generality`, `check-doc-examples`, `ts-canary.sh`) does not use the mark: SIGTERM and SIGINT at 6 moments each gave the whole right answer and exit 1; SIGHUP ended it with a signal and no exit code. The build of the DRT and its runners start no TypeScript. There is no language service.
- **Rows.** 13 in `packages/front/test/ended-checker.test.ts`, 7 in `packages/cli/test/ended-checker.test.ts`. Seen red with a part taken out: the question (5 rows), the comparison, the new text, the two turns for a Ctrl-C, the way out of `verify` (3 rows). Two rows hold what we rest on: no second answer after the mark, and `release` at the close. The first gets up to four tries with more patience, for a busy machine.
- **Cost:** one question takes 0.01 ms.
- **Run:** both files; tsapi, front-hygiene, sweep-program-reuse, kept-checker-panic-runs, extract-cache, project, diagnostics, pipeline and verify-interrupt, 879 of 879; vitest-projects; types. Not run: the full check, the gate, the whole front and cli suites.

### 2026-12-29T00:21Z · obj-O3-375 · the review's findings, repaired; head 32e537919
- **A correction.** The text above says that no such run ends with exit 0. That is wrong for a program with a `//@ requires` or `//@ ensures`. Its annotations are read in a second TypeScript process, and `specs.ts` took every error there for a fault of the annotation. Ended there, `extract` ended with 0 and wrote the program without the specification, with a TSL-E262; `verify` went on and did not name it (found by a868d9042a7000864). The older code has the same `catch` around the same place, so main should do it too; that is read, not run. No false theorem comes of it: a statement is missing.
- **Repair.** `specs.ts` throws a `CheckerEndedError` on. It is the only program opened inside another run of the front end.
- **Rows.** The program of `packages/cli/test/ended-checker.test.ts` has an annotation now, and each command is run with each of its two processes ended, ahead of the last question that matters and ahead of the second. Without the repair 5 of 7 are red.
- **The comparison of outputs** (`scripts/lib/output-worker.mjs`) stored an error that a program gives twice as its answer, and this one always reads the same. The worker now ends itself, so the program is asked once more and counts as not compared. One row in `tests/compare-outputs.test.ts`, red without it.
- **To the list of places:** `scripts/check-assumptions.mjs` starts a process of its own too and closes it in a `finally`: safe by reading. `check-determinism`, `gen-loop-examples`, `gen-tsir-goldens`, `record-tsir` and `tsl-census` go through the front end and do not take the error for an answer: by reading.
- **Run:** both files 20 of 20, the 5 rows of compare-outputs about a new program, types. The other files above ran on 907e745b5 only.

### 2026-12-29T00:23Z · obj-O3-375 · main as it is, now run
- With the front end of main: a real `verify` of a program with one `//@ ensures`, the second TypeScript process ended by SIGTERM ahead of question 86 of 87: "extract: pass", "verdict pass", **exit 0**. Neither its output nor the report names the TSL-E262. So the paragraph under "Why" that no such run passes ("No false result comes out of `verify`") holds for the theorems only: a wanted statement is missing without a word. This task closes it.

### 2026-12-29T00:44Z · obj-O3-375 · annotations that are not read; head 4791d9326
- **It was not so already.** `verify` left every faulty annotation at "pass": TSL-E260 to TSL-E263 were in the program and nothing of `verify` read them. Now each is named in the output and in the report, the extraction step fails and the exit is 1; the steps after it still run. `verify` of the corpus does the same. `extract` and `analyze` name them as before and keep their exit codes: neither says "pass".
- **Errors that are none of an annotation.** The `catch` around the reading of the annotations is gone. What an annotation can be at fault for is told apart by its kind: errors of TypeScript, an answer the checker cannot give (`1e999`), nesting past the bound, a text that closes or swallows the wrapper around it. Everything else goes through. In `verify` it reads "ts-lean internal error: …", exit 4, where it read "project refused". A source that is gone when its annotations are read is an error too; it was passed over.
- **Found on the way: a wrong reading.** `//@ ensures true); return (false` was accepted and read as `true`. It is TSL-E260 now.
- **One bad annotation takes the others of its function with it**, as before: a part of a specification would read as the whole. The step says so in one sentence and does not name the good ones. Other functions keep theirs, also where the checker cannot read one (before, one such line took all annotations of the program).
- **Silent on purpose:** a comment that does not begin its line (`f() //@ ensures …`), and the tags of other tools (T-P6-326). The first is in docs/cli.md now. A line above a refused function, a type or nothing is TSL-E261, so it fails `verify`.
- **Rows.** 12 in `packages/cli/test/unread-annotations.test.ts` (nine kinds, `--gate`, a good one, a defect), 3 in `mutation-specs-effects-specs.test.ts`, and in `verify-project.test.ts` one more run of the real Lean: two theorems PROVEN beside such a line, verdict "fail". Without the change 14 of the 15 are red; the 15th is the good annotation. The run with the real Lean was not tried without it.
- **Run:** 22 files (nine of the cli, twelve of the front, vitest-projects): 1694 of 1695. The one red row wanted the new file in SPAWNING_TESTS; repaired, vitest-projects 11 of 11. Types. Not run: the full check, the gate, the whole front and cli suites, the feature files.

### 2026-12-29T01:12Z · obj-O1-rev-430 · review → done (head e6a014f53)
- Did: read the whole difference 12ce84df6..e6a014f53, each head as it came. The findings on 907e745b5 and 4791d9326 (the annotations' own process; default and pattern parameters, line ends, project settings that kept annotations from being read) are repaired.
- Acceptance: 1, 7 and 8, the table, the places and the cost are in the entry of 00:08Z (with the correction of 00:21Z), read and not measured again. 2 to 6, the rows of the two ended-checker files. 9 and 10, unread-annotations, mutation-specs-effects-specs and verify-project (real Lean, two theorems PROVEN beside an unread line: fail). 11 is deferred to the sentinel (§9.2).
- Tree: 1649417999e950cf2e5620cbfc194710eaa93c7b before this entry.
- Probes, on this head: each of the two TypeScript processes ended at its last question that matters and at question 2, in `extract` and in `verify`: 8 of 8 exit 5, nothing written; undisturbed, exit 0. Programs with annotations of every form I could think of: each is read or named, except an annotation in a `.d.ts`, silent and said in docs/cli.md. Nine ways to name a `types` entry in tsconfig: no annotation is lost silently. Whole `verify` with real Lean of a function with a default parameter: TSL-E262 with its line, verdict fail, exit 1, the other steps still run.
- Mutants: none by me; those of the author are in his entries.
- Commands: `npx tsc -p packages/tsconfig.json` 0; nine files (three of the cli, five of the front, vitest-projects) 753 of 753; tests/compare-outputs 95 of 95.
- Limits: a package found only through `typeRoots` is not seen by an annotation (nor by the program, which refuses it too); an annotation nested past 256 levels takes all annotations of its program with it, each named.
- Not run: `pnpm check`, whole suites.
- Valid for: this head, and one move of it if range-diff shows only "=".
- Baseline-only: no. Regenerated artifacts: none. Flakes: none.

### 2026-12-29T02:15Z · obj-O1-rev-430 · done holds for the moved head 8f193d972
- Did: read `git range-diff 12ce84df6..tsl/T-P6-578-before-main 54852dab4..8f193d972` and the difference of packages/cli/src against 54852dab4. Commits 2 and 4 are "=". Commits 1 and 3 differ only in lines around the changes, the imports of verify.ts and target.ts: T-P6-472 is not on main. The lines of the task itself are the reviewed ones.
- Tree: 3c8c85f87edcb5d34f3c1b09f3e14d20cd46dd60 before this entry.
- Commands, on this head: `npx tsc -p packages/tsconfig.json` 0; the two ended-checker files, unread-annotations and mutation-specs-effects-specs 66 of 66. Each of the two TypeScript processes ended at two places, in `extract` and in `verify`: 8 of 8 exit 5, nothing written.
- By the author on this head: nine files 206 of 206, verify-project with real Lean and compare-outputs among them.
- Not run: `pnpm check`, whole suites.
- Valid for: this head, and one move of it if range-diff shows only "=".
