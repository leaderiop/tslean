---
id: T-P6-614
title: "The longest test files do no work twice: they set the length of every gate and of the check of main"
phase: P6
lane: process
status: done
owner: obj-O7
claimed_at: 2026-12-29T10:36Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "lakefile.toml"
  - "lean/TsLeanJudge.lean"
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/src/lean/audit.ts"
  - "packages/cli/src/lean/index.ts"
  - "packages/cli/src/lean/inspect.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/judge-build.ts"
  - "packages/cli/src/lean/judge-built.ts"
  - "packages/cli/src/lean/judge-library.ts"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/src/lean/kernel-audit.ts"
  - "packages/cli/src/lean/recorded.ts"
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/src/lean/verdict.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/axiom-audit.test.ts"
  - "packages/cli/test/fixtures/lean/**"
  - "packages/cli/test/kept-library.test.ts"
  - "packages/cli/test/lean-judge-build.test.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "packages/cli/test/library-takes-no-part.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/verdict.test.ts"
  - "packages/cli/test/verify-matcher-deps.test.ts"
  - "packages/cli/test/verify-project.test.ts"
  - "packages/cli/test/verify-shipped-build.test.ts"
  - "scripts/check-lean-axioms.mjs"
  - "scripts/check-lean-seam.mjs"
  - "scripts/gen-judge.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "spec/changes/CCR-EL-614.md"
  - "spec/components/013-tsl-report.md"
  - "tests/gate-table.test.ts"
  - "tests/test-tree-purity.test.ts"
  - "tests/translate-front-free-guard.test.ts"
  - "vitest.config.ts"
  - "tests/source-rows-guard.test.ts"
  - ".reports/tsl/verify/report.json"
kpis: []
adrs: []
evidence: []
---

# T-P6-614 — The longest test files repeat less

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 (objective O7) on the coordinator's order (the owner's first priority).

## Goal
The test files that take the most processor time, and those that end last, do each piece of work once. No row is lost, and no mistake that a row finds today stays unseen.

## Why
A file runs in one process, so the longest one sets how long a gate and the check of main take, whatever the machine has free. Measured on 214a9c092 in the check of main, each file alone under load: `verify-shipped-build` 398 s (592 s in another run), `verdict` 310 s and 4.4 GB, `axiom-audit` 213 s, `kept-library` 208 s, `verify-project` 193 s.

## Instructions
1. From the check of main: the ten files with the most processor time and the ten that end last.
2. For each: what its time is spent on (builds of Lean, Node, the checker), and what it does more than once.
3. Remove the repeated work, first in `verify-shipped-build` and `verdict`. A file whose rows need nothing of each other may be divided too: that shortens the check, not the processor time, and the two are given apart.
4. T-P6-517 (a store of built packages) and T-P6-520 (records by the results of the extractions) come first where they bring the same gain.
5. When `packages/cli/src/pipeline/verify.ts` is touched: the refusal "was changed after the generated library was built" also says that starting `verify` again is safe.

## Decision (coordinator, 2026-12-29)
Measured: nearly all of the time of each Lean run of `verify` goes into reading our own audit program, the same 1,970 lines each time. Decision C of T-P6-419 ("the audit as a compiled program: no") is replaced by this task, because the hash condition there (instruction 3) can be met. The conditions:
1. The SHA-256 of the compiled program is committed, for each Lean version, and compared in every run before the file is used, on the same bytes that are then loaded (copy first, hash the copy, load the copy). Lake's trace is not enough: it lies beside the file. If the hash differs or there is none, the text is read, and the report says which of the two was used.
2. The committed hash can only come from a build of the committed text: a row builds it afresh and compares, and the gate asks for that row when the text, its imports or the Lean version change.
3. The compiled part and the text give the same report, over the corpus and over the rows with cheating libraries, and a row shows that the compiled one was really used.
4. A library with a constant named like one of ours gets the same answer from both forms, without the false sentence that Lean's compiler declares it.
5. Nothing else of the judge moves: where `verify` distrusts compiled files, the text is read.

Where another machine makes other bytes, it only loses the gain; look at GitHub's run and say it in the handoff log. The reviewer writes `done` only when all five hold.

## Acceptance criteria
- [x] A table: each changed file, processor seconds and elapsed seconds before and after, measured in the same way.
- [x] Every row that was there is there; the mistakes that the changed rows find are planted before and after, with the same result.
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-29T15:05Z · obj-O7 · in-progress → review
- **Did:** branch `tsl/O7-longest-test-files`, seven commits on 5fd175016 (T-P6-517), code head 0370a69fd. Lands with or after T-P6-517.
  - The text of the program that audits is also the module `lean/TsLeanJudge.lean`, written by `scripts/gen-judge.mjs`. Its compiled file is used only when its SHA-256 is the committed one (`judge-built.ts`); else the text is read. `project.auditProgram` says which.
  - The rows import the part of Lean that they need, and `verify-shipped-build` extracts the corpus once.
  - For that, the rows of `verify-shipped-build` with `--lake-root` call `verify` in the test process, no longer through the command line; the rows of a new project still start it. No row lost its title.
  - After T-P6-593 the module, its hash and ten recordings in `packages/cli/test/fixtures/lean/` were made again.
- **A repair after the first review (45f3bf0bc):** the combined run of `verify` loaded the compiled program, but its audit records did not say so. The report was right. A row in `verdict.test.ts` was red. `audit.ts` and `verdict.ts` changed. The later commits change `verdict.test.ts` only: one case for each run that can load the program or read it.
- **Seconds, processor / elapsed.** Each file alone, before (5fd175016) and after (0836de9de) side by side, nothing reused, one pair each, load 26 to 53.

| test file | before | after |
|---|---|---|
| verdict (39 rows before, 43 after) | 409 / 363 | 234 / 240 |
| verify-shipped-build | 375 / 325 | 241 / 231 |
| axiom-audit | 210 / 177 | 100 / 88 |
| kept-library | 215 / 166 | 208 / 161 |
| library-takes-no-part | 506 / 451 | 152 / 157 |
| verify-project | 193 / 170 | 137 / 128 |
| verify-matcher-deps | 13 / 12 | 6 / 6 |
| pipeline | 26 / 23 | 26 / 24 |
| lean-toolchain | 35 / 65 | 35 / 65 |
| together | 1,982 | 1,139 |

  New is `lean-judge-build`: 54 / 58, measured alone on an earlier head. With it the gain is about 790 processor seconds of 1,982. `verdict` has four rows more since. `kept-library` gains nothing that one pair can show. `tests/gate-table.test.ts` was not timed.
- **Commands:** 24 test files, 1,384 tests on 980b705e4, exit 0; `verdict` 47 of 47 on 0370a69fd, with the real Lean; type check of the packages 0; `check-lean-seam` ok on 980b705e4.
- **Mistakes planted, all found:**
  - On 0370a69fd, by the rows without Lean: `introspect` hands over the text; an audit hands over the text; the last run decides what the report says; the pipeline forgets the form; the pipeline always says "compiled"; a separate audit loses it; the combined run loses it; the combined run always says it. This last one lived on 980b705e4, and the new rows find it.
  - Before the rebase, not repeated since: the hash not compared; the hash of the text not compared; the Lean version not compared; never compiled; not built when it is missing; searched and not named; our module counted as one of Lean's; the text changed without a new hash; used without a wall; the report always says "compiled"; the pipeline reads the text; three about which modules are Lean's (`onlyBorneOut`, `readable`, `toolchainNames`).
  - In `library-takes-no-part`, with the old import and with the new one, the same rows red both times: entries, structures, matcher, metadata, state, changed.
- **Not done:**
  - Criterion 2 is open for the reviewer: planting before and after was done for `library-takes-no-part` only.
  - The run on GitHub: nothing is pushed yet, so whether that machine makes the same bytes is not known. Where it does not, the text is read and only the gain is lost.
  - What a user gains per `verify`: waits for the quiet window.
  - `pnpm check`, whole suites and `gate.mjs`: not run.
- **Regenerated:** the ten recordings, by `node scripts/gen-judge.mjs` and then `node scripts/lean-scenarios.mjs --write`. T-P6-458 generates them anew after this.
- **Flakes:** none seen.
- **Next:** rebase over the landings on `main`, then the gate. A change of `introspect.ts`, `inspect.ts` or `kernel-audit.ts` needs both generators again.

### 2026-12-29T16:25Z · a091-successor-2 · review → done
**Verdict: approved** at the code head 0370a69fd; I changed no code and no test. It has to land with or after T-P6-517, on which it stands.

**The five conditions**
1. The hash is committed for the Lean version and compared on the bytes in memory; each run of Lean gets its own copy of these bytes, named by its path. My own build of the text in an empty folder gave 441640ce7cc9…, the committed hash.
2. `gen-judge.mjs` takes the hash from a new build. `compiled-judge` is asked for when the module changes; a change of the TypeScript text asks for `cli-suite`, which holds the same row; a change of `lean-toolchain` or `lakefile.toml` asks for every check.
3. Both forms gave equal reports, times aside: the combined run, the introspection and both audits of the real corpus and its proofs (1,437 lines for the combined run). At 980b705e4 no row held the form of the introspection when it runs alone; two mistakes of mine lived there, and the rows of 0370a69fd find both.
4. Ten reports about three libraries of mine that take the names of our module, constants, class and structure are equal in both forms, and none calls such a name one of Lean's compiler.
5. Without a wall the text is read. In the text of the judge only two things moved: what a run is asked is handed in (`Asked`), and our own module is not counted as one of Lean's (`ofLean`).

**The author's question about `verify-shipped-build`:** its rows at `--lake-root` lose nothing in the test process. `main.ts` adds only the end of the process; the timeout, the folder of the copies and the exit code are those of `runVerify`. The store of builds was off before too, by `TSL_BUILD_STORE` in `vitest.config.ts`, which the command line inherited. Two mistakes planted before and after turn the same rows red. The rows of a new project still start the command line.

**Run by me**
- At 980b705e4: lean-judge-build, verdict, axiom-audit, gate-table: green. kept-library: red once, since TsLean was not built in my worktree, and 11 of 11 after the build. At 0370a69fd: verdict 47 of 47. On top of 0054a3e26, axiom-audit, verify-matcher-deps and verify-shipped-build: 40 of 40, with an empty folder named as the store in the last one, which has no effect since the store is off.
- Eight mistakes in the new code, all found by now: the hash not compared; the text changed without a new hash; the compiled file believed without a wall; our module counted as Lean's, with the hash made again; the text read and "loaded" said; the combined run loses the form; the introspection alone reads the text; one text run hidden by the others. A ninth was badly made and shows nothing.
- **Criterion 2**, seven mistakes on 5fd175016 and again on that tree, the same rows red each time: in verify-shipped-build the user's compiled files used, and an unread place not refused; in axiom-audit an unsafe constant, a used axiom, the refusal of the kernel, and `run_cmd` as a refused word; in verify-matcher-deps `sparseCasesOn` forgotten. With the six of the author in library-takes-no-part. For verdict, kept-library, verify-project, pipeline and lean-toolchain, where rows were added or follow a changed text, nothing was planted before and after.

**Also run:** `pnpm typecheck:packages` and `check-lean-seam`: exit 0.

**Not run:** the gate, whole suites, `pnpm check` (deferred to the sentinel, §9.2: its box is ticked for that). The author's seconds were not measured again. What GitHub's machine makes of the text is not known: with other bytes the text is read there, and only the gain is lost.

**At the rebase:** T-P6-584 brings `scripts/check-test-types.mjs`; the new and changed tests here have not seen it. When `introspect.ts`, `inspect.ts`, `kernel-audit.ts` or what they put into the text has changed, `node scripts/gen-judge.mjs`, then `node scripts/lean-scenarios.mjs --write`, and the reviewer reads the difference.

### 2026-12-29 · obj-O7 · two guards that the trial landing turned red, repaired
- **Found** by a7951d5ea849e3dc6 in the trial of place 2, on 4737145d5. Neither guard is loosened.
- **`test-tree-purity`:** `gen-judge.mjs` wrote into the repository without a `--check`. It has one now: it builds the text again, writes no file of the repository, and ends with 1 where `lean/TsLeanJudge.lean` or `judge-built.ts` is not what it would write. It stands in `SCRIPT_ALLOWED` with its reason and that code; the row names three generators. Both modes build in a temporary folder with the settings of the repository, so the compiled file of the repository is no longer removed under a run beside it.
- **`translate-front-free-guard`:** `verify-shipped-build.test.ts` stands in `KEEP_FRONT`. Its rows run the whole of `verify`: two on new projects by the command line, the others on the corpus in this process, with one extraction. A recording is no way out: it holds no schema domains, so the extraction step would fail, and each `exit 1` of those rows would be there for another reason than the compiled file.
- **By hand:** `--check` on the committed files: 0. A line more in `TsLeanJudge.lean`: 1, that file named. Another hash in `judge-built.ts`: 1, that file named; then the write mode gives back the committed bytes.

### 2026-12-31T06:56Z · obj-O7 · what a user gains per `verify`, by processor time
There is no quiet window, so this is processor time (user + system) and not the clock. Before is 4c6d03511, after is 0054a3e26, in turns, on a loaded machine; the first run of each, which fills the caches, does not count.

| `verify` of | before, two runs | after, two runs | gain, mean |
| --- | --- | --- | --- |
| a small project with a proof library | 25.2 and 31.8 s | 17.1 and 19.1 s | 10 s of 28 |
| the corpus | 49.8 and 64.7 s | 49.2 and 54.0 s | 6 s of 57 |

For the small project each run after is below each run before. For the corpus they are not apart: one pair differs by half a second only, so its gain is likely and not shown.
