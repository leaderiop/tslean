---
id: T-P6-515
title: 'A run with `--lake-root` builds every package from its sources in a folder of its own: compiled files that lie in the folders of the user prove a false statement'
phase: P6
lane: process
status: done
owner: obj-O1
claimed_at: 2026-12-28T15:34Z
size: L
priority: critical-path
depends_on: [T-P6-513]
human_gate: null
touches:
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/src/lean/audit.ts"
  - "packages/cli/src/lean/index.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/src/lean/kernel-audit.ts"
  - "packages/cli/src/lean/lakefile.ts"
  - "packages/cli/src/lean/package-copy.ts"
  - "packages/cli/src/lean/source-scan.ts"
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/src/lean/workspace.ts"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/node-cli.d.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/package-copy.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/verify-shipped-build.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "spec/changes/CCR-EL-511.md"
  - "spec/components/013-tsl-report.md"
  - "packages/cli/src/lean/compiled.ts"
  - "vitest.config.ts"
  - "scripts/check-lean-seam.mjs"
  - "spec/process/definitions-of-done.md"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "packages/cli/src/lean/node-lean.d.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-511
---

# T-P6-515 — A run with `--lake-root` builds every package from its sources in a folder of its own

> **Filed 2026-12-28T13:44Z under PROTOCOL §16** (O1) by obj-O1, on the coordinator's order, from T-P6-513. An edge of T-P6-316.

## Goal
The run never uses a compiled file that lies in a folder of the user, and changes none of them.

## Why
Tried on main at 87e5b9e52 with the real command and `--lake-root`. The source says `def MyP.claim : Prop := 1 = 2`; a compiled file made from `:= True` lies in its place, with the trace of the source: `MyP.t : MyP.claim` is PROVEN, the audit is clean, the verdict is `pass`. The same for `D.claim` in a package that the library requires by path. The kernel rejects a forged proof, but nothing compares a definition with its source. From T-P6-513 on the report names the packages that were compiled before the run; it does not make the result true.

## What is known
- The compiled files must not be deleted: the folder is the user's, and other runs may read it.
- A module without a trace is built again (`Lake/Build/Common.lean`, `SavedTrace.replayIfUpToDate'`). A compiled file whose source belongs to no library is loaded by Lean without Lake ever building it: leaving out the traces alone is not enough.
- The artifact cache is read by default. Without a system cache (`LAKE_CACHE_DIR` set and empty) it is `.lake/cache` of the project. A package may also ask for a ready build of its release (`preferReleaseBuild`), unless `LAKE_NO_CACHE` is set.

## The study (2026-12-28, tried with Lake 4.34.0 itself, not yet through `verify`)
- A workspace of ours works without tricks. Each package was copied without `.lake` into a folder of ours, with a manifest that we wrote. Lake takes the folder from that manifest, also when the `path` in the lakefile leads nowhere. The case above, which passes in the user's folder, fails there with `⊢ 1 = 2`.
- Lake's artifact cache is not used: it believes what lies in it, and its keys have 64 bits. A store of our own is T-P6-517, after the wall. Until then every package is built in each run.
- mathlib cannot be used today: it has a `lakefile.lean`, which the audit refuses. No task until a project needs it.

## Instructions
1. Each run makes a workspace of ours: a copy of what the build of each package may read, and a manifest that we write. The list of the packages comes from the manifest of the user; TsLean is the repository of `--root`, built, as with `--project`. A missing manifest and a package that is not there are refused by name; nothing is fetched.
2. The copy is checked after copying: no link that leads out of the package, no special file, no compiled file under any name (`.olean`, `.ilean`, `.c`, `.trace`, a shared library), also outside `.lake`. A package that needs such a file, or a `srcDir` outside itself, is refused by name.
3. **Before Lake runs:** a module name that two sources can answer is refused by name, with both files: the libraries of the user, the packages it requires, the generated root, TsLean and the other libraries of the repository. So are two packages of one name. Building from the source does not close that: a library `TsLeanCorpus.Apps.NumberGuardErasure` of the user has a source, only not the one that was translated (found by a868d9042a7000864 in the review of T-P6-513). Tried on 54cd030e7, a first and a second run: it proves nothing false today, for Lake refuses it ("could not disambiguate the module …; multiple packages provide distinct definitions"). That refusal is Lake's, not ours.
   **After the build, in any case:** the audit checks for each module that it loaded outside the toolchain that its compiled file is the one we expect: in the build folder of the one package of our workspace that has its source. Any other file, or a module without such a source, fails the audit by name. This half holds against ways that nobody thought of.
4. The files of the user are never written. Our manifest is written before the files are first recorded: on main the first `verify --lake-root` of a new project with a good proof fails, "lake-manifest.json was changed after the generated library was built", since Lake makes that file during the run (found by a868d9042a7000864). The check keeps looking at that file.
5. What stays open until T-P6-472, said here and in the report: Lean code of a package runs while it is built. Without the wall it can write wherever the user can, into the copies of other packages and into our own library too. Its row belongs to T-P6-472.
6. The docs name mathlib under the known limits.

## Acceptance criteria
- [x] The study, sent to the coordinator and agreed on 2026-12-28
- [x] Rows by the real command, red before: the library's own package, a package by path outside the folder, a compiled file whose source belongs to no library — `verify-shipped-build.test.ts`, "at --lake-root they are not used either"; red on T-P6-513 with `MyP.t PROVEN` in its first case, which ends the row; the two others were false by hand in the study
- [x] Rows: each refusal of 1 to 3, by name — `package-copy.test.ts`, "refuses by name" (15 cases) and "refuses a link" (3)
- [x] Rows for the check after the build: a loaded module whose compiled file is not the expected one, and one without a source, with the refusal before Lake taken out — `verify-shipped-build.test.ts`, "a loaded module has one compiled file": the check itself, called with such folders. Through the command nothing reaches it any more
- [x] A row: the very first `verify --lake-root` of a new project with a good proof passes — `verify-shipped-build.test.ts`, "a new project at --lake-root"
- [x] A row that stays: a library of the user with the name of a generated module proves nothing, whoever refuses it, we or Lake — `verify-shipped-build.test.ts`, last part of the row of the false claims: we refuse it before Lake runs
- [x] In that case the build line said "1 error(s); 54 of 54 generated modules built", while in a plain `lake build` the root module failed too: does `verify` leave a failure out of its message? — No. The count is of the generated modules, which were all built one by one; the error is listed beside it. The refusal now comes before Lake, so the case does not arise
- [x] A row that compares the whole folder of the user before and after a run — `verify-shipped-build.test.ts`: both folders, in the passing and in the failing runs
- [x] The time of a run with a real library of ours at `--lake-root`, before and after: what the store of T-P6-517 must bring — the table in the handoff
- [x] The entry `b:compiled-before` of T-P6-513 goes; the report says what 5 says — gone from the claims, the report, the digest and the spec; the build line and spec 013 §1.2 say what 5 says
- [x] A key that decides where a source is and that our reader does not know is refused by name (from the review) — `package-copy.test.ts`, "refuses by name" (each form its own case), and two of them by the real command in `verify-shipped-build.test.ts`
- [x] Lake's artifact cache is not read for the repository's own package either (from the review), with a row through `verify --project` — `verify-shipped-build.test.ts`, "what lies in Lake's artifact cache is not used" and "`verify --project` does not use a changed entry"
- [x] A form that is lost says why and what the user can do — `package-copy.test.ts`, "says what is not copied"; the `include_str` case by the real command
- [x] The kept library (T-P6-472 has the program) — moved to T-P6-472 with its rows, by the coordinator's decision of 2026-12-28T19:20Z: a list of the compiled files that is compared at the end breaks an honest run beside it. Spec 013 §1.2 names the case as open
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T17:50Z · obj-O1 · claimed → review
- Did: `verify --lake-root` copies the library sources of the user's package and of all it requires into a folder of the run (`packages/cli/src/lean/package-copy.ts`, new), writes their lakefiles and the manifest, builds and audits there, and removes the folder. After the build of every target the audit step checks that each loaded module has exactly one compiled file, in the build folder of the package of its source (`misplacedModules`, `compiled.ts`). Both kinds of lakefile that we write say `enableArtifactCache = false`. What T-P6-513 had for this case (`b:compiled-before`, `project.compiledBefore`, `onCompiledBefore`) is gone. The copying is a fifth door of the Lean module (`scripts/check-lean-seam.mjs`, merge-gate 37), so that no other test runs again after a change of it.
- The rule: a file that somebody else made is never an answer; what is built is built from the source shown, and what answers for another source is refused by name.
- False before (T-P6-513, real command, verdict `pass`): `MyP.t : MyP.claim` PROVEN, source `1 = 2`; the same for `D.claim` of a package by path and for a compiled file of no library. Now the build fails. Found on the way with Lake itself: a changed entry of Lake's artifact cache gives a definition that is not that of its source, with `LAKE_CACHE_DIR` alone. Closed for our two kinds of lakefile, with a row.
- Lost at `--lake-root`, each refused by name or by a failed build:
  1. a required package that is not there (Lake fetched it before);
  2. a library that holds a link, a special file, or a file that Lake or Lean makes;
  3. a `srcDir` outside its package; two packages of one name, or one with two;
  4. a library with a module name of ours, or whose name has a part that is no letters, digits, `_` or `-`;
  5. a library that reads a file outside its own folder while it is built (`include_str`), or that needs a build key we do not know: its key has no effect.
  A `lakefile.lean` was refused before as well. No program of the corpus changes.
- Acceptance: `npx vitest run --maxWorkers=2` on `verify-shipped-build`, `package-copy`, `pipeline`, `claims`, `verify`, `verdict`, `module-isolation`, `library-takes-no-part`, `lean-toolchain`, `vitest-projects`, `run-check`, `load-flakes`, `stryker-lean-skip`, `blocking-calls-guard`, `gates-on-the-repository`, `front-hygiene`: 16 files, 1286 of 1287 tests passed; red was rule (d) of `vitest-projects`, since `package-copy.test.ts` took its folder from a helper that starts processes. It makes its own now, and `package-copy`, `vitest-projects`, `run-check`, `load-flakes`, `blocking-calls-guard`, `gates-on-the-repository` passed again: 6 files, 125 tests, exit 0. `npx tsc -p packages/tsconfig.json`, `node scripts/check-lean-seam.mjs`, `node scripts/check-gate-readers.mjs --any`: exit 0.
- Time: our own proof library as a project outside the repository (46 modules, 12,046 lines, 956 theorems, all PROVEN before and after):

  | run | wall s | user + system s | load at start and end |
  |---|---|---|---|
  | before, first | 40.9 | 97.8 + 28.8 | 26, 27 |
  | before, second | 32.2 | 31.8 + 3.8 | 27, 22 |
  | after, first | 51.3 | 107.5 + 30.1 | 22, 37 |
  | after, second | 61.1 | 116.1 + 43.5 | 37, 49 |
  | after, third | 42.0 | 99.7 + 44.7 | 39, 31 |

  Every run now costs what a first one cost: about 4 times the processor time of a second run, and 1.3 to 1.9 times the wall time. T-P6-517 has to bring this back. The reports of two runs after are byte-identical; against before they differ in the three `compiled-before` places and the build line.
- Baseline-only: no
- Probes: `node scripts/hand-mutants.mjs`: 18 mutants, 18 killed, 0 survived, 0 errors, in two lists. The first list ended red without a mutant: `not-removed` had left a folder where a row looks. That row has a temporary folder of its own now, and all mutants of its file ran again, green before and after. All before the last move onto main and before the copying became a door of its own.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations:
  1. The packages come from the lakefiles, not from the user's manifest: a new project has none, and it would be one more file to believe. Lake's own rule for the folder is kept (`path`, else `.lake/packages/<name>` of the workspace).
  2. Only the root file and the folder of each library are copied, not all that a package holds.
  3. The refusals look at each source before it is copied; after it, only that the copy is a regular file. A user who changes files during the run is not covered.
- Open: Lean code of a package runs with the user's rights while it is built and can write into the other copies and into our library (T-P6-472); said in the build line, spec 013 §1.2. `.plan/ARCHITECTURE.md` still says four doors; a plan commit follows the landing. T-P6-448 and T-P6-473 change `verify.ts` too: the later one rebases.
- Next: review, then T-P6-472 on top.

### 2026-12-28T19:55Z · obj-O1 · review → review
- Did, after the review of ed0bd45b4:
  1. `unreadPlace` (`lakefile.ts`) refuses by name every key that decides where a source is and that is not read as Lake reads it: other forms of a `[[lean_lib]]`, its `name` or `srcDir`; a `srcDir` or `packagesDir` of the package; `source`, `subDir` or another form of `path` in a `[[require]]`; a text over several lines; a `package-overrides.json`. Lines with comments are read now.
  2. Every `lake` of ours runs with `LAKE_ARTIFACT_CACHE=false`, which holds for a package that says nothing, as the repository's own.
  3. The repository counts for "two packages of one name, or one with two". A library whose name Lean writes in «» is refused before the build (it ended in the audit before).
  4. Each refusal says what to do. A build in which something was not there says what is copied.
  5. `kept-library.ts`, new, on the order of the coordinator: before Lean code of others is built, the files below `.lake/build` of the repository are listed beside it, and compared when the run ends. A change removes all of them with their traces, and the run fails and says so. `verify` and every build of the oracle first compare for runs that were killed.
- False before, all with the verdict `pass`: a theorem about a source other than the built one, with a `srcDir` we did not read; a changed cache entry for a package that says nothing; `known (JsNum.int 2) = pure false` for `return Number.isFinite(n)`, after the build of another project had changed `TsLean/Num.olean` (T-P6-472 has the program). None holds now.
- Lost besides those of the first entry: the forms of 1, which were built from the wrong source or not at all, and the names of 3, which never passed.
- Acceptance: 17 files (`package-copy`, `verify-shipped-build`, `kept-library`, `pipeline`, `lean-toolchain`, `verify`, `verify-interrupt`, `verify-project`, `oracle-build`, `module-isolation`, `front-hygiene`, and six of `tests/`), 1107 of 1120 passed; the 13 red ones were rows of the seam gate, whose fixture did not know the new file. Repaired, and `lean-toolchain.test.ts` passed whole. `tsc`, `check-lean-seam`, `check-gate-readers --any`: exit 0.
- Probes: 27 mutants for the new checks, 27 killed, green before and after (`node scripts/hand-mutants.mjs`).
- Time: the list and the comparison take about 25 ms on our 1,889 files. The table above still holds for the rest: until T-P6-517 a second run at `--lake-root` costs about four times the processor time.
- Deviations:
  1. The list of a killed run is compared, and the library goes only when something was changed; a run ended by Ctrl-C does not cost a new build. It holds the inode, the size and the time of the last change, which no program sets.
  2. A file that came in between is removed alone, and once no other run is alive: it may be a module that the proofs needed.
  3. A file that is missing is no change: Lake builds it.
- Open until T-P6-472: code that outlives the build and writes after the comparison; a removed or changed list; a changed source or another file of the repository that is not compiled; another run at the same time that reads a changed file before the comparison. A changed trace is found. Also open: `verify` does not list for `--proofs` at the repository itself, whose proofs are ours.
- Regenerated artifacts: unchanged
- Flakes: none
- Next: review, rebase over gate 2, gate; then T-P6-472, then T-P6-517.

### 2026-12-28T19:00Z · obj-O1-rev-430 · review → done (head 6651514df)
- Did: independent review, two rounds. ed0bd45b4 was not approved: a `srcDir` that we did not read led to another source than the one Lake builds, and Lake's artifact cache was believed for the repository's own package. Both are closed. I read the changes of bf60accc0 and 6651514df.
- Lakefiles: 19 forms written by the reviewer, read by `unreadPlace`: each `srcDir`, `name`, `path` and `source` in another form than the one we read is refused, by this check or as a forbidden key; the others are read right (a comment behind the value, CRLF, a `srcDir` of a `[[lean_exe]]`).
- Kept library, one run, with the real `verify --project --proofs` on a copy of the repository: the proof library moved the folder `TsLean` of the compiled files away and put a link to a copy with another `Num.olean` in its place. `compare` alone does not see that, since each listed file is only missing. The marks of the loaded modules do: verdict `fail`, each file named; the link was gone after the run.
- Kept library, two runs at the same time, with the two functions of `kept-library.ts` alone, not with `verify`: a run that began while another one was building code of others can read a changed or a new file and not find it, if the file changed between its `settleKeptLibrary` and its `listKeptLibrary`, or if the other run removed everything first. Spec 013 §1.2 names this case ("another run at the same time"), and T-P6-472 closes it.
- Acceptance: `npx vitest run --maxWorkers=1 packages/cli/test/kept-library.test.ts packages/cli/test/package-copy.test.ts packages/cli/test/verify-shipped-build.test.ts` on 6651514df: exit 0, 3 files, 20 passed. `check-plan --touches-diff T-P6-515`: 29 changed paths, all inside.
- By the author, not repeated by the reviewer: 45 mutants, all killed; the other test files (1107 of 1120, the 13 red ones repaired and that file run again); the four quick checks; the time of a run.
- Tree: 1d59e26d287ed5427185ec8740f79421dd7ad072 (6651514df)
- Not run: the wide test files; the gate runs them. `pnpm check`: deferred to the sentinel (§9.2).
- Valid for one move, onto main with gate 2, if the range-diff shows only "=". Otherwise the head goes back to the reviewer.
- Baseline-only: no
- Probes: the programs above; no mutants by the reviewer
- Regenerated artifacts: none by the reviewer
- Flakes: none
- Open, proposed for T-P6-472 or before it: count a listed file that is missing as a change, make the list before `settleKeptLibrary` runs, and compare the lists of the other runs at the end too. That closes the two cases of a changed file above; a new file stays open.
- Next: rebase over gate 2, range-diff, gate.

### 2026-12-28T19:32Z · obj-O1 · done → review
- Did, by the coordinator's decision of 2026-12-28T19:20Z: the lists of the repository's compiled files, the comparison at the end and the removal of the library are out (point 5 of the entry of 19:55Z). `packages/cli/src/lean/kept-library.ts` and its test are gone, with the calls in `verify`, `pipeline/verify.ts`, `target.ts` and `drt-corpus.ts`. Nothing else is changed. The three-run program and its rows belong to T-P6-472 now.
- Why: the list holds every compiled file. When an honest run beside it builds one of them again, the first run fails with "changed" and removes the library while the other is building. The reviewer found it by reading. That it happened is not shown.
- Open until T-P6-472, said in spec 013 §1.2: the code of a proof library can change a compiled file of the repository, and a later run believes it; a theorem about `Number.isFinite` that is false in Node is then PROVEN. It was so on main before this task.
- The branch was moved onto 30fe76b2e before (tsl/O1-lake-root-5): four conflicts in `commands/verify.ts`, where main's new report code stays without what belongs to `compiledBefore`.
- Acceptance: `npx vitest run --maxWorkers=2` on `package-copy`, `pipeline`, `lean-toolchain`, `verify-shipped-build`, `verify`, `oracle-build`, `vitest-projects`, `run-check`, `load-flakes`, `stryker-lean-skip`, `front-hygiene`, `blocking-calls-guard`, `gates-on-the-repository`: 13 files, 1074 of 1074 passed. `tsc` and `check-lean-seam`: exit 0.
- Probes: none new; the code that stays is as it was. Those of the 27 mutants of 19:55Z that were for the lists have nothing to change any more.
- Regenerated artifacts: unchanged
- Flakes: the reviewer had 2 red of 276 in one run on 845a0e3a0, the cause unknown; two later runs there were green, and one here with 453 tests on the same head
- Next: a868d9042a7000864 reads this commit; then the gate.

### 2026-12-28T19:44Z · obj-O1-rev-430 · review → done (head 3c27722ca)
- Did: read 3c27722ca and the branch after its move onto 30fe76b2e. The commit only takes the lists and the removal of the library out, with their calls, their test and their text; no other code changed, and no name of them is left in `packages`, `scripts`, `tests`, `docs`, `spec` or `vitest.config.ts`. What stays: the copy of each package, the refusal of a place that we do not read, the artifact cache shut off, the message for what is not copied, and the check of the loaded modules after the build. This entry replaces mine of 19:00Z; what that one says of the kept library no longer applies.
- Open, and right in spec 013 §1.2 and CCR-EL-511: a later run believes a compiled file of the repository that the code of a proof library changed. It is a false PROVEN that main has too; T-P6-472 closes it, and has the program.
- Acceptance: on 3c27722ca, exit 0: `npx vitest run --maxWorkers=2` on `verify`, `pipeline`, `claims` and `package-copy` of `packages/cli/test`, 276 of 276; `--maxWorkers=1` on `verify-shipped-build`, 7 of 7. `tsc -p packages/tsconfig.json`, `check-lean-seam` and `check-plan --touches-diff T-P6-515` (24 paths, all inside): exit 0.
- Tree: 4883ce3cdc4c27e7b0f0cebc56fa5d07262a1a9c (3c27722ca)
- Not run: the wide test files; the gate runs them. `pnpm check`: deferred to the sentinel (§9.2).
- Valid for one move onto main, if the range-diff shows only "=". Otherwise the head goes back to the reviewer.
- Baseline-only: no
- Probes: none new; the lakefile forms of 19:00Z are for code that did not change
- Regenerated artifacts: none
- Flakes: one, unexplained: 2 of 276 red in my first run on 845a0e3a0, one of them the first corpus row of `verify.test.ts`. I kept only the end of that log. Three later full runs of the same four files were green, one of them on this head. If the gate sees it red, keep the whole log
- Next: range-diff on the new main, then the gate.

### 2026-12-28T20:18Z · obj-O1 · done → review
- Did: the whole task as one change on the tree of both gates (tsl/together-448 with T-P6-448, tsl/together-519-551 with T-P6-473) and main, on the coordinator's order. Only `packages/cli/src/pipeline/verify.ts` had conflicts, in three places: `compiledBefore` goes, `failed` keeps T-P6-448's `generated` and its line for `gaveUp`, the import keeps T-P6-473's `withFindings`.
- A second build of T-P6-448 never meets copied sources: only `--lake-root` copies packages, its Lean is committed, so `declarationsAt` is null, `gaveUp` stays empty and `runSteps` builds once. With `--project` nothing is copied, and T-P6-448 stops before the proof library is built. By reading, no row.
- Acceptance on this tree: `npx vitest run --maxWorkers=2` on `package-copy`, `pipeline`, `claims`, `lean-audit`, `lean-toolchain`, `verify-shipped-build`, `verify`, `verify-project`, `module-isolation` and the seven files of §9.2: 16 files, 1329 of 1329 passed, load 75 to 99. `tsc` and `check-lean-seam`: exit 0.
- Probes: none new
- Regenerated artifacts: unchanged
- Flakes: none in this run
- Next: when both gates are on main, the same change goes onto it; a868d9042a7000864 reads the range-diff.

### 2026-12-28T22:19Z · obj-O1-rev-430 · review → done (head 0e3b90277)
- Did: `git range-diff 84824e3e5..f3dce1400 4739af8a8..0e3b90277` shows only "=". I had read f3dce1400 against 3c27722ca before: the three places in `packages/cli/src/pipeline/verify.ts` where T-P6-448 and T-P6-473 meet this task keep what each needs.
- A second build of T-P6-448 never meets copied sources, confirmed by reading: `packagesOfUser` is true only in `corpusTarget` with a folder for the copies, there `declarationsAt` is `null`, so `gaveUp` stays empty and `runSteps` builds once. A project has `packagesOfUser: false`. No row says it.
- Open, and right in spec 013 §1.2 and CCR-EL-511: a later run believes a compiled file of the repository that the code of a proof library changed. It is a false PROVEN that main has too; T-P6-472 closes it.
- Acceptance: on 0e3b90277, exit 0: `npx vitest run --maxWorkers=2` on `verify`, `pipeline`, `claims` and `package-copy` of `packages/cli/test`, 293 of 293; `--maxWorkers=1` on `verify-shipped-build`, 7 of 7. `tsc -p packages/tsconfig.json`, `check-lean-seam` and `check-plan --touches-diff T-P6-515`: exit 0.
- Tree: b8402750691bef8c8e33a0c04f041b13fd8fb84e (0e3b90277)
- Probes: none new; those of 19:00Z are for code that did not change
- Mutants: none by the reviewer on this head
- Not run: the wide test files; the gate runs them. `pnpm check`: deferred to the sentinel (§9.2).
- Valid for one move onto main, if the range-diff shows only "=". Otherwise the head goes back to the reviewer.
- Baseline-only: no
- Regenerated artifacts: none
- Flakes: one, unexplained: 2 of 276 red in my first run on 845a0e3a0, one of them the first corpus row of `verify.test.ts`; I kept only the end of that log. Every later run of the same files was green, this one too. If the gate sees it red, keep the whole log
- Next: the gate.
