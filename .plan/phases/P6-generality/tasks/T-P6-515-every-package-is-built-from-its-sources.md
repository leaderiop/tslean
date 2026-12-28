---
id: T-P6-515
title: 'A run with `--lake-root` builds every package from its sources in a folder of its own: compiled files that lie in the folders of the user prove a false statement'
phase: P6
lane: process
status: claimed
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
  - "packages/cli/src/lean/kept-library.ts"
  - "packages/cli/src/lean/node-lean.d.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/test/kept-library.test.ts"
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
- [ ] Rows by the real command, red before: the library's own package, a package by path outside the folder, a compiled file whose source belongs to no library
- [ ] Rows: each refusal of 1 to 3, by name
- [ ] Rows for the check after the build: a loaded module whose compiled file is not the expected one, and one without a source, with the refusal before Lake taken out
- [ ] A row: the very first `verify --lake-root` of a new project with a good proof passes
- [ ] A row that stays: a library of the user with the name of a generated module proves nothing, whoever refuses it, we or Lake
- [ ] In that case the build line said "1 error(s); 54 of 54 generated modules built", while in a plain `lake build` the root module failed too: does `verify` leave a failure out of its message?
- [ ] A row that compares the whole folder of the user before and after a run
- [ ] The time of a run with a real library of ours at `--lake-root`, before and after: what the store of T-P6-517 must bring
- [ ] The entry `b:compiled-before` of T-P6-513 goes; the report says what 5 says
- [ ] A key that decides where a source is and that our reader does not know is refused by name (from the review)
- [ ] Lake's artifact cache is not read for the repository's own package either (from the review), with a row through `verify --project`
- [ ] A form that is lost says why and what the user can do
- [ ] The kept library (T-P6-472 has the program): before Lean code of others is built, a list of the compiled files is left beside them, and it goes only when they were compared after the build; a change removes all compiled files and traces, and the run says so; the list of a killed run is compared before the next run believes anything
- [ ] Rows on a copy: the program of T-P6-472 with its three runs, and the same with the second run killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
