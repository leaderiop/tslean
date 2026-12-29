---
id: T-P6-520
title: "After a change of the front end only the extractions run again: a test whose noted extractions all give the same result keeps its record"
phase: P6
lane: process
status: done
owner: obj-O3-rev-409
claimed_at: 2026-12-28T15:58Z
size: L
priority: critical-path
depends_on: [T-P6-519, T-P6-594]
human_gate: null
touches:
  - "packages/front/test/overload-function-types.test.ts"
  - "packages/translate/test/support/recorded-program.ts"
  - "scripts/lib/test-record-trace.c"
  - "scripts/record-tsir.mjs"
  - "scripts/lib/written-program.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/front/src/extract.ts"
  - "scripts/check-extract-callers.mjs"
  - "tests/check-extract-callers.test.ts"
  - "scripts/lib/noted-extractions.mjs"
  - "scripts/lib/shadow-extractions.mjs"
  - "tests/shadow-extractions.test.ts"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/test-record.mjs"
  - "tests/noted-extractions.test.ts"
  - "tests/test-record.test.ts"
  - "tests/test-reuse-changes.test.ts"
  - "scripts/lib/front-doors.mjs"
  - "tests/front-doors.test.ts"
  - "scripts/lib/required-tools.mjs"
  - "tests/required-tools.test.ts"
  - "scripts/gate.mjs"
  - "scripts/run-check.mjs"
  - "scripts/lib/suite-record.mjs"
  - "tests/suite-record.test.ts"
  - "tests/support/gate-world.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: ["04fff30f3", "edddddc88", "b3bec660d", "e7c71fd32", "65145d8de"]
ccr: null
---

# T-P6-520 — After a change of the front end only the extractions run again

> **Filed 2026-12-28T14:38Z under PROTOCOL §16** (O3) by obj-O3-rev-409, on the coordinator's order, from the study in T-P6-519. **Reviewer: af5dd0310fcfda82d, who reviews the design before anything is built.** It starts after the first step of T-P6-519 (the lazy import), not after the whole of it.

## Goal
After a change of the front end, the programs of a test are extracted again, and the test itself runs only when one of the results is another.

## Why
A test of `packages/cli`, `features` or `packages/translate` sees of the front end only what an extraction gives. Today every change of a source of the front end runs all of them again. Elapsed seconds of the files that ran after one comment line in `packages/front/src/lower/expr/call.ts` (T-P6-519; 4,266 s in all):

| | files | seconds | that this could spare, at most |
| --- | --- | --- | --- |
| `packages/cli`, without `verdict` and `library-takes-no-part` | 30 | 981 | about 850 |
| `features` and `packages/translate` | 11 and 24 | 219 and 291 | about 450 |

What it costs to extract the programs again comes off these numbers: 345 programs took 54 s with 8 threads on a loaded computer (T-P6-363).

## Design to be reviewed
1. **The note.** One door notes each extraction that a run asks for: the program, the options, and the hash of the whole result. The door is in the product's own entry, not in the tests.
2. **The whole result:** TSIR, outcomes, findings, reliances, schema domains, or the refusal with its full text and place.
3. **The look-up.** When of all inputs of a record only sources of the front end changed, each noted program is extracted once with the sources as they are, once for all tests that ask for it. If all hashes are equal, the record counts.

## A record may count by its results only if all of this holds; else the file runs
- The run and its child processes loaded the front end through that door alone. The tracer lists every opened file, so an import of an inner module is seen.
- Each request had plain options. A callback (`onLoaded`, a counter of queries, a checker of its own) hands out more than the result. The door's own use of `onLoaded` for the schema domains is part of the result.
- The front end wrote nothing to the console, and the test does not time it, count its queries, measure its memory, interrupt it or make it fail on purpose. The tracer does not see this: such files are on a list, with a guard that looks for the words. In doubt a file is on it.

## Shadow mode
Until 50 real changes have been compared, nothing is skipped: the output says "would count" for a file, and the file runs. One file that would have counted and was red, or had other counts, is a fault of the design: it is explained and repaired, and the 50 begin again. The daily check without any reuse stays for good.

## Known limit
A change that makes the front end slower or hungrier with the same output: the tests that keep their record do not notice it. What notices it: `scale-sweep.test.ts`, which looks at the front end itself, and the daily check without reuse.

A module behind the door that leaves something, a table or a counter, in a module that the test also takes itself: the imports do not show it. For this reason only `write.ts` may be taken beside the doors.

## Acceptance criteria
- [x] The design is approved by the reviewer before the first commit of code — the entries of 2026-12-28T15:28Z to 17:20Z
- [x] A row for each condition above: the file runs when it is broken — `tests/noted-extractions.test.ts`, `tests/front-doors.test.ts`; "runs" means here: the shadow mode does not say that the extractions stand for it
- [x] A row for each part of the result: a change of it alone makes the file run — `tests/noted-extractions.test.ts`, "the text of a result": the hash is over the text of the whole result, so no part has to be named, and a value that the text cannot say makes no note
- [x] The shadow mode runs in each check and gate, skips nothing, and its report names each miss — `tests/shadow-extractions.test.ts`
- [x] What making and comparing the notes costs in a full run, measured; over 1 % of its processor time needs a reason — about 0.7 % for small files and 0.1 % for heavy ones, added up from measured parts; see the entry of 2026-12-29T00:45Z and the review

**The task was split on 2026-12-29, by the coordinator's decision.** The report over 50 changes, the look-up, the skipping and the times before and after are in T-P6-580. So `done` here says that the notes are made and compared, not that anything is saved.

## Out of scope
- The front end's own tests: see T-P6-519 for the numbers
- Skipping a test file: T-P6-580

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T15:28Z · obj-O3-rev-409 · the design, for review by obj-O3-375; no code yet

**Where the note is made.** In `extractProgram` of `packages/front/src/extract.ts`. The command line reaches it through `packages/cli/src/pipeline/extract.ts`, about 20 tests of `packages/translate` and two of `packages/smt` call it by `../../front/src/extract.ts`, and both ways end there. `extractProgram` of `lower/module.ts` is behind it and makes no note: a file that imports it runs.

**What a note holds.** The request in the form of `packages/translate/test/support/recorded-program.ts` (T-P6-363): the tsconfig, the plain options, and for a program outside the repository all its files, since the test removes them. Its name is the hash of its content, so it is stored once. That file also takes the absolute paths out of a result. Beside it the hash of the whole result, or of the refusal: code, message and place of each error. The schema domains of the command line are part of the result; `extractProgram` makes them for a note by the same `schemaInputDomains`. A value that the canonical text cannot hold (a function, a map, a class) makes no hash, and the file runs.

**No note is missing in silence.** Three checks, and each that fails makes the file run:
1. *Each process that loaded the front end has said so.* A test can start a program with an environment of its own, so a variable that names the folder of the notes can be lost. The tracer sees every process: it gets one more line, the process that opened `packages/front/src/extract.ts`. Each of these must have written `loaded` at the import and `ended n` with the number of its requests; each request must have its result. A process that was killed has no `ended`.
2. *Nobody took anything else of the front end.* The modules on the list of the test that are not of `packages/front` may import from it only `extractTypeValid`, `extractProgram` of `extract.ts`, `ProjectErrors`, `assertTypeValid` in the one place of the command line, and types. An import by `*`, `export *`, or of another name makes the file run. This is read from the texts, as `staticImports` does; the same reader as the guard in `scripts/check-extract-callers.mjs`, not a second one.
3. *Only sources of the front end changed.* All that differs from the record is below `packages/front/src/`. One other input, and the file runs, as today.

**What no check sees** is a list with a guard, as the task says: a test that times the front end, counts its queries, measures its memory, interrupts it or makes it fail on purpose, and one that looks at its standard output. `onLoaded`, `registry`, `reportOwnershipOnly` and `numberInputs` need no list: a request with one of them is no plain request.

**When it is asked.** The records are looked up first, as today. For those that differ only below `packages/front/src/`, the requests are put together, each once, and extracted in worker processes, 8 at most, the memory of T-P6-363. A record counts when each of its requests gives the same hash. The answers are kept by the name of the program and the key of the front end's sources, so the gate and the check of main ask once.

**The control in shadow mode.** The first run asks all noted programs with the sources unchanged. A hash that is another one there comes from the design (a path, an order, the time) and not from a change; until there is none, the 50 do not begin. After that the output says for each change: would count, or which request gave another result; and the file runs.

**What it can bring, and the cost.** At most about 1,300 of the 4,266 elapsed seconds of T-P6-519; from it goes the extraction: 345 programs took 54 s with 8 threads on a loaded computer (T-P6-363). The programs of the command line are not among those 345 and are not counted yet. **The first step is that count**: requests, different programs, and their seconds, from one run with notes only. If the extraction costs more than half of what it saves in processor seconds, this task ends there with its numbers.

**Order:** the note and the tracer's line; the count; the checks 1 to 3, each with its row; the shadow mode; nothing is skipped before 50 changes.

**Questions to the reviewer.** Is the line of the tracer enough for a worker thread, which has the number of its process? I hold yes: the notes count requests per process, not per thread. And: may a note be made in a run that takes shared modules (T-P6-479)? The sources of the front end are still opened there, because the cache is asked by the text of the module; a row should hold that.

### 2026-12-28T15:30Z · obj-O3-rev-409 · the design after the review of obj-O3-375; where it differs from the entry above, this one holds

1. **The hash sees what a test sees.** It is taken over the text of the result in its own order of keys. `undefined` and a missing key, `-0` and `0`, `NaN` and `null` are different there. A value that the text cannot say makes no hash.
2. **A source of the front end that was read as a text.** Such a record would count wrongly: the results are equal and the text is not. So the file runs when
   - a file below `packages/front/` is on the list and is not reached by the imports of the run, or a folder there is on its lists;
   - or a module on the list that is not of the front end names a path of `packages/front` in a string that is no import. The tracer writes each look once, so of a source that is both imported and read as a text the list alone does not tell. A path put together by a search of folders is seen by the lists.
3. **The key of the kept answers** holds all that an extraction reads beside the program: every module that `extract.ts` reaches by imports, from the texts as they are now, `packages/tsir` among them; and `sharedPart`, with the installed packages, the tools, the machine and the environment.
4. **The program is named before and after the extraction.** Two names, no note. No note either when TypeScript loaded a file outside the set of the request, as `scripts/record-tsir.mjs` refuses it.
5. **A record that counted this way is not written again.** The old one stays as it was, with its list and its key, and the next change is judged against it.
6. **Only a result or `ProjectErrors` makes a note.** Any other end of `extractProgram` makes none, so the file runs.
7. **Threads.** The line of the tracer tells processes apart and not threads: vitest runs the tests in a thread. So `new Worker` in a module on the list makes the file run. The places that load no front end, such as `packages/drt/src/tsrunner.ts`, are named in a list with a guard on it.
8. **Shared modules (T-P6-479).** A note may be made there: vitest names a cache entry by the text of the module, so the source is opened. Read in the code and not run; a row holds it.
9. **The control with unchanged sources** also compares a request that one run makes twice.

**Known limit, added:** state that the front end keeps from one request to the next in one process. The extractions run again in another order and beside others, so they do not show a change that brings such a leak. Only the daily check without reuse does.

Each of 1 to 7 has a row. The order stays: the note, the line of the tracer and the count come first, and the count can end the task.

### 2026-12-28T15:58Z · obj-O3-rev-409 · design approved by obj-O3-375, claimed
- Point 2 is narrower, on the reviewer's word: only a string that names a path of `packages/front/src` makes the file run, or one that names `packages/front` alone or a folder above it that is walked. A changed fixture of `packages/front/test` makes the file run already, as an input of its own.
- The count comes first, with a patch that does not land: it can end the task.

### 2026-12-28T16:13Z · obj-O3-rev-409 · the count: the task goes on
A patch that does not land (branch `tsl/T-P6-520-count`) noted each call of `extractProgram` in the 57 files of `packages/cli`, `packages/translate` and `features` that still run after a change of `lower/expr/call.ts`, once T-P6-519 has landed. Four at a time, on a busy computer.

| | files | processor seconds of the files | requests | different programs | seconds to extract each once |
| --- | --- | --- | --- | --- | --- |
| all | 57 | 1,790 | 494 | 308 | 287 |
| extraction below half of the run | 50 | 1,455 | | 86 | 53 |

- **The bound of the design holds:** the extraction costs less than half of what it can save. Its seconds are elapsed ones; the checker is a process of its own, whose processor time was not measured. Even at two processors for each second the first row stays at a third, and the second at 7 %.
- **One rule more: a file is asked only when its noted extractions took less than half of its run.** Seven files are over it (`unsound-programs`, `scale-bound`, `extract-crash-freedom`, `hidden-arguments-end-to-end`, `external-lossy-arguments`, `container-of-a-claimed-record`, `main`): they hold 222 of the 308 programs and most of the extraction, and run as today.
- **What it can bring is at most 1,455 processor seconds**, of 6,176 for the whole check after the one comment line. The conditions of the design take files away from that; how many is not known yet.
- Options: 493 of 494 requests have `onLoaded` alone, which `extractTypeValid` always sets; whether the caller set one of its own has to be noted there and not in `extractProgram`. One has `reportOwnershipOnly`.
- One of the 57 was red in the count (`cross-module-ref`), and green in three runs alone, one of them with the notes: taken for the load, its reason was not kept.

### 2026-12-28T17:20Z · obj-O3-rev-409 · the rule about half of the run is approved by obj-O3-375
- A file is asked only when its noted extractions took less than half of its run; a note without a time counts as over it. A file that is not asked runs, so the rule can cost only time. The reason: the seven files over it use 335 processor seconds and would need 222 more programs, 234 s of extraction.
- The red run of `cross-module-ref` in the count: cause unknown, not "the load". The next red one is kept with its output.

### 2026-12-28T22:45Z · obj-O3-rev-409 · what a test may take beside the doors, and two traps of the record tool; branch `tsl/T-P6-520-on-main`
- **The rule is looser than in the design, for the shadow mode only** (yes of obj-O3-375, with conditions). The design let a test take nothing of the front end but the doors. Now it may also take `write.ts`, and runs when `write.ts` or what it imports changed. Any other module makes the test run: the registry loads its areas by a computed `import()`, which a reader of imports does not see.
- **The strict rule is asked beside it** (`allowed: new Set()`), and the report of the shadow mode shall name both for each file. One wrong "would count" of the looser rule: back to the strict one. A repair starts the 50 again.
- **A missing tool was a trap.** The versions of lake and z3 are part of each key, so `test-record.mjs keys` without elan's folder in the PATH called every file changed, with exit 0. It now ends with 2 and names the tool; so does the check, and the gate refuses with 3.
- **Why the files of `features/` left no record:** a suite with a record for each file was only `packages/<pkg>` for the queue, so `vitest run features/` ran as plain vitest. It is a suite now. A check that runs everything anew writes no records either.
- **The untyped door:** `noted-extractions.mjs` repeats a request through the door that the test used. It called it by a computed name, which the guard on `extractProgram` did not see. The name is written out now, and the module and its test are two new entries of that guard, accepted by the coordinator. If the module ever uses the answer for anything but the comparison, its entry falls.
- **That guard now sees a computed name** (the coordinator's condition): `front[name]`, a computed key or `...rest` in a pattern, `Object.values(front)`, also when the module is imported by a computed path beside a path of the front. Twelve rows for what it finds, four for what it leaves. It finds the old call, and no other place in the repository. It does not see a module object that is given to another function.
- **Tests:** the 39 files that the changed scripts reach, and vitest-projects, ran on bbd68ace1: 1,823 rows green, 3 red, all from this change. The two red files and those of the repairs are green since; the others run again after the rebase.
- **Left:** the look-up with kept answers, the list with its guard for console, time, counts and interrupts, the shadow mode (50 changes, and by the coordinator's word a day of landings without a miss), the control with unchanged sources, the review of the code.

### 2026-12-29T00:20Z · obj-O3-rev-409 · the shadow mode is built and costs no extraction; the task is split
- **It asks nothing again.** The design wanted each noted program extracted once more. In the shadow mode the file has just run, so what it noted now is compared with what its record noted before (`scripts/lib/shadow-extractions.mjs`). The look-up is needed only when a file is skipped, and is in T-P6-580.
- **A record has a second key,** `rest`, of all its inputs but the sources of the front end. With it "only the front end changed" is exact: it holds for the tools, the packages and what lies outside the repository too.
- **The list with a guard became a rule without a list.** In a module of the tests, a word for the time, the memory, an interruption or a replaced function makes the file run. One module is excepted with its reason (`run-command.mjs`). And when a changed module of the front end writes to a stream, every file runs.
- **An installed package is not asked:** vitest loads one with threads of its own, and it is on every list.
- **Since T-P6-564 the test workers are processes,** and vitest reads the front end in another one than the test. The notes took that for a process that had lost them. Repaired, with a row on a real test of this repository.
- **One trial** on five test files with one comment in the front end: the extractions would have stood for four, none wrongly; the fifth takes `extract.ts` in another way. By the texts 52 files outside `packages/front` may ask; the rule about half of the run takes some of them away.
- **Left:** the cost of the notes, the review.

### 2026-12-29T00:45Z · obj-O3-rev-409 · the cost of the notes; ready for review at aab9e3a96
- **The cost, in processor seconds, with counters around the work of the notes.** 21 test files at random (without packages/front, which makes no notes; one of the 21 was red, see below): the notes 0.36 of 175. Six heavy ones (`cross-module-ref`, `verify-project`, `compiled-fixpoint`, `verify` and two of translate): 0.19 of 828. The recorder reads the notes and makes the second key in 1 ms for a file.
- **At the start of each Node process** the module of the notes takes 8 ms. 13 small files start 28 processes, `cross-module-ref` 9, `verify` 34.
- **The comparison after a change** took 0.3 s for each file and was over the limit: it read every module anew for each file, and once for each rule. Repaired in aab9e3a96: 0.4 s once in a run, then about 10 ms for each file (elapsed; 9 files compared, 13 asked for).
- **Together,** added up from these parts and not measured as one run: about 0.7 % for small files and 0.1 % for heavy ones, so under the 1 % of the criterion.
- **A defect found by the way, repaired in 08bf4b172:** `tests/noted-extractions.test.ts` was red when the recorder ran it. Its child has the recorder's notes already, and `askAgain` left them in their place and answered nothing. A row has that case. The file stays without a record all the same: one of its tests starts the tracer, and there can be no tracer below another one.
- **Run on 08bf4b172 or aab9e3a96:** noted-extractions 27 of 27; shadow-extractions, front-doors and test-reuse 119 of 119. Not run since: the other affected files, 21 of which were green on 438858773 (574 tests); the tests of translate, cli and drt, which the gate runs.
- **Next:** the review. The branch is in conflict with T-P6-479 in `test-record.mjs` and `test-reuse.mjs`; I move it when that is on main, and run the affected files again then.

### 2026-12-29T04:10Z · obj-O3-rev-409 · on T-P6-589 and T-P6-590; ready for the last look at d0463b61e
- **The branch is `tsl/T-P6-520-on-589c`:** T-P6-589 (b4dc3ac97), the three commits of T-P6-590 unchanged, then this task. It lands after both. `takenBy` asks the reader of T-P6-590 (`importsOf`) and has none of its own any more.
- **One limit more:** what an extraction leaves behind beside its result (files in the folder of the program, listeners for signals) is in no note. A change of only that would be said to stand.
- **Run on 8f434a64e,** the same code but for one expression: 16 test files, 658 of 659 green, the typecheck too. The red row is `test-reuse.test.ts`, "a run that is interrupted has ended when the answer comes", of T-P6-479: green in 10 of 10 repeats, cause not known.
- **Run on d0463b61e:** front-doors, shadow-extractions, import-reader and the typecheck, green.
- **Mistakes by hand** in how `front-doors.mjs` uses the new reader: 9, of which 8 are caught. The ninth showed a maximum without effect, which is gone.
- **Not run:** the tests of translate, cli and drt, which the gate runs.
- **Conflicts to come:** with `tsl/O7-B3` in `packages/cli/src/pipeline/extract.ts` and `scripts/lib/test-record.mjs`. I move the branch again when gate B is on main.
- **Nothing is skipped by this task.** That is T-P6-580, after the shadow mode has seen its changes.

### 2026-12-29T04:30Z · obj-O3-rev-409 · after the second look of af5dd0310fcfda82d; code at 8f934b23f
- **Two rows more:** a word that makes the file run stands before or between the imports of the front end; TypeScript read a file that the name of the request does not hold. Each is red with the mistake that the reviewer planted.
- **More words:** `new Date()`, `console.time`, `uptime`; `getHeap…`, `gc`; `import.meta.glob`, whatever it finds; and a rule for a replaced part of `globalThis`, `global`, `process`, `fs`, `os` or `path`, `process.env.X =` too. By the texts 29 test files may ask, as before: none falls away by it.
- **Limit:** the rule about replaced parts goes by these names. An object that got another name first is not seen, nor another module.
- **z3 or lake missing** ends a check in the local profile too, on purpose: the tests that need them would be red at the end anyway.
- **With T-P6-594:** a program behind mounts goes through `leave_there`, where `loads` has to be called with the translated place. Who lands second does it, with a row.
- **Run on 8f934b23f:** front-doors and noted-extractions, green, and the typecheck; shadow-extractions was green just before the last edit of a test.

### 2026-12-29T09:03Z · obj-O3-rev-409 · on main after gate B and T-P6-591; code at e7c71fd32, branch `tsl/T-P6-520-on-gate-b`
- **The move:** the commits up to 8f934b23f are the same but for the first one, which met gate B in two files. In `packages/cli/src/pipeline/extract.ts` its `CheckerEndedError` and our `schemaDomains: true` stand together. In `test-record-trace.c` `leave` has both changes, and `leave_there` calls `loads`.
- **A front end opened behind a wall** is written down by the name it has here, also through a link. A row holds it; without the call, with the link in place of its target, and with the name behind the wall it is red. **Limit:** a program with process numbers of its own (`--unshare-pid`) is known by the number of the machine, which it cannot say itself. Its extractions stand for nothing, so the test runs.
- **Three rules of the repository were red on the new base, none was loosened:**
  - `front-doors`: `CheckerEndedError` is on the list of names that give no more than a note. It is the class of an error; an extraction that ends with it is noted as failed.
  - `receiver-mutation`: nothing but a test may load `scripts/record-tsir.mjs`. `askAgain` did, for `writeProgram` alone. That function is now in `scripts/lib/written-program.mjs`, word for word, and the gate runs the recorder's check when it changes.
  - `test-tree-purity`: `noted-extractions.test.ts` made its folder in the repository. It is in the temporary folder now, also green when that is outside the repository.
- **Run on e7c71fd32:** 1,115 of 1,115 in 29 test files, among them those of the change, of the records and of `compare-outputs`; `source-readers`, `guards`, `static-steps` and `source-rows` of the gate; `record-tsir.mjs --check`, 490 recordings; the typecheck, which covers `packages/` alone.
- **The red row of 8f434a64e** has its cause in T-P6-600, which goes with gate E.
- **Not run:** the gate, the whole suites, `pnpm check`.

### 2026-12-29T09:06Z · obj-O3-375 · review, approved; review → done
The reviewer is agent af5dd0310fcfda82d of the filing line. Read: the whole difference at a60d3bd0f, what was added at 8f934b23f, and the range-diff to 732ea0d3b with its three new commits.

- **Findings on the way, all answered in the code:** requests of a thread that loads the front end twice; the reader of imports; words for mocks, the time, the memory and replaced parts; a test that lists a folder holding the front end; a front end opened behind a wall.
- **Mistakes by hand:** 17 at a60d3bd0f in `front-doors.mjs`, `shadow-extractions.mjs` and `noted-extractions.mjs`; none ends a process. 14 were caught. Two had no row and have one now; the third changes nothing, since `treeOf` refuses such a commit too.
- **`CheckerEndedError` among the names of the door:** right. It is the class of an error, and an extraction that ends with it is noted as failed, so it stands for nothing.
- **`loads` in `leave_there`:** right. It takes the place here, after links. Where that place is not known, the record has no key, and the shadow mode compares with none.
- **Run on 732ea0d3b:** front-doors, shadow-extractions, noted-extractions, required-tools, check-extract-callers, import-reader, test-record and gate-table, 419 of 419.
- **The cost is not from one full run,** as the criterion says, but added up from measured parts. T-P6-580 needs times before and after anyway; the whole can be measured there.
- **Not run by me:** the tests of translate, cli and drt, the check of the recordings, the types.
- **Limits that stay, for T-P6-580:** those of the entries above. Above all, a replaced function is seen only under the names in the list, and what an extraction leaves behind beside its result is in no note.
- `pnpm check` is deferred to the sentinel (§9.2).

### 2026-12-29T11:24Z · obj-O3-rev-409 · done → review: a configuration that is given by its whole path
- **Asked for by the coordinator:** the four programs of T-P6-619, whose TSIR depends on the order in which the checker is asked (`fixtures`, `schema-union-text-mapper`, `schema-nested-record`, `schema-tagged-struct`), give the same bytes cold and asked again. Compared for both doors: alone in a new process, noted in a process that had extracted others before, and asked again three times. Each extraction opens a checker of its own.
- **Found while comparing:** about a hundred calls in our tests give the configuration by its whole path, most of them for a program in a folder that the test made. Their answers were never the same in two runs, for two reasons, so the shadow mode counted such a test as one with another answer, and the saving would have looked too small. Nothing could be skipped wrongly by it.
  - The result holds the name as it was given, and `askAgain` gave another one. The request now says that the path was whole (`whole`), and it is asked in that form.
  - The `contentHash` of the program covers that path. For such a request it is written as "the content hash", when it is the hash of the rest of the program, which the text holds; any other value stays.
- **Rows:** a program of a test and one of the repository, each by its whole path, noted and asked again; one program in two folders; a hash that is not that of the rest stays. The first was red without each of the two repairs.
- **Run:** noted-extractions, shadow-extractions and front-doors, 120 of 120.

### 2026-12-29T11:27Z · obj-O3-375 · review of 65145d8de, approved; review → done
- **Can the replaced hash hide a difference? No.** `contentHash` reads the program without its own field and nothing else, and the text holds all of the program. It is replaced only when it is the hash of that rest. A front end that gives a wrong hash keeps it in the text, so the answer is another one. `packages/tsir`, which makes the hash, is an input of its own: when it changes, not only the front end has changed.
- **A configuration named through a link, or by a relative path in another spelling:** it is asked again in the plain spelling, so the answer can be another one. Then the file runs. That is the safe side.
- **Planted in noted-extractions.mjs:** any hash is replaced; the request does not say `whole`; it is asked again by the relative path. Each made a new row red. A fourth, the hash replaced for a relative request too, stayed green: it hides nothing for the same reason as above, so it needs no row.
- **Run by me:** noted-extractions 31 of 31, shadow-extractions and front-doors 89 of 89.
