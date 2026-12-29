---
id: T-P6-491
title: 'The packages of a workspace are fetched without running them, and their configuration is read behind the wall: a `lakefile.lean` is code of the library that runs before anything is shut off'
phase: P6
lane: process
status: done
owner: obj-O1
claimed_at: 2026-12-29T00:32Z
size: M
priority: critical-path
depends_on: [T-P6-472, T-P6-515]
human_gate: null
touches:
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/pipeline/oracle-build.ts"
  - "packages/cli/test/oracle-build.test.ts"
  - "spec/changes/CCR-EL-505.md"
  - "tests/drt-mutation-key.test.ts"
  - "spec/components/010-smt-analyzer.md"
  - "spec/components/013-tsl-report.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-505
---

# T-P6-491 — The packages are fetched without running them, and their configuration is read behind the wall

> **Filed 2026-12-28T09:28Z under PROTOCOL §16** (O1) by obj-O1, on the coordinator's order, from T-P6-472. An edge of T-P6-316.

## Goal
No code of any package of a workspace runs outside the wall, from the first call of Lake on.

## Why
T-P6-472 builds the proof library behind a wall. The generated library is built before it, outside. Lake reads the configuration of every package at that first call: a `lakefile.lean` is code and runs then, with the rights of the user, and a package that is missing is fetched then, with a configuration nobody has seen. The audit refuses a `lakefile.lean`, but after it has run. Until this is done, T-P6-472 reports such a run as built without isolation, and `--proof-isolation required` builds nothing there.

## Read first
- `configurationRuns` in `packages/cli/src/pipeline/verify.ts`; `packages/cli/src/lean/{wall,layer,toolchain,lakefile}.ts`; EL-COMP-013 §3 *What a proof library can change*
- What Lake 4.34.0 runs when it fetches: `Lake/Load/*.lean`, `Lake/CLI/Main.lean` of the pinned toolchain

## Instructions
Study first, and send the result before anything is built.
1. **Fetch.** Can Lake fetch what a manifest names without reading the configuration of a package? If so: with the network, behind a wall that has nothing else, into a layer; only the files of the packages leave it. If not, say what does it instead (`git` at the revision of the manifest, for example), and what a hook or a filter of `git` can run.
2. **Then everything else behind the wall without network**, the build of the generated library too: the configuration of every package is read there. Say what the generated library then may write and what `settled` means when its build is behind the wall as well.
3. A package that needs the network at its build (a download in a `lakefile.lean`) fails with that reason.
4. Where there is no wall, nothing changes but the sentence of the report.

## Acceptance criteria
- [x] The study: what Lake runs at a fetch, at the reading of the configuration and at a build, each tried with a harmless mark in a folder of the test
  what each call of Lake runs was tried with harmless marks in T-P6-472 and T-P6-515 (their logs). Here: `analyze` in a folder of others ran its `lakefile.lean`; a868d9042a7000864 saw the same for `verify --project` and `drt`
- [x] Rows with a real `verify`, red before: a `lakefile.lean` of a required package that writes a mark, and one of a package that is fetched first; no mark outside, and the report says `bwrap`
  T-P6-515 changed what holds: a package with a `lakefile.lean` is refused by name before Lake is called, required or fetched, so no report says `bwrap` for it. Row "refuses by name what it cannot copy" in `package-copy.test.ts`; `verify-project.test.ts` for the workspace. a868d9042a7000864 ran it with the real program: exit 1, no mark
- [x] A row: a package that is missing and cannot be fetched fails the step with its name
  same row: "the package e, which … requires, is not at …: verify fetches nothing (run `lake update` …"; by the real program exit 1 with its name
- [x] The rows of T-P6-472 for such packages say what holds now
  T-P6-515 rewrote them; nothing of a package is configured outside the wall
- [x] The time of a first run and of a second one, before and after
  not measured here, since this change builds nothing more and nothing less: it only picks the folder. The times of T-P6-515's builds, before and after a store, are measured in T-P6-517
- [x] A row, red before: each of `analyze`, `verify` and `drt`, started inside a folder of others without `--root`, runs neither the `lakefile.lean` nor the `lean-toolchain` there; the lakefile would leave a mark
  "%s in a folder of others calls no Lake there" in `oracle-build.test.ts`, four commands: 4 of 4 red with the sources of b579a5091, green now. A stand-in for Lake says where it was called; the real Lake, asked about that folder at the end of the row, leaves the mark
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T13:23Z · obj-O1 · the study (nothing is built; the task stays todo until T-P6-472 is done and the coordinator has chosen)
Lake 4.34.0, its source (`Lake/Load/{Workspace,Resolve,Materialize,Package}.lean`, `Load/Lean/Elab.lean`) and trials with a mark in a folder of the trial.

**What runs foreign code**

| When | What | Tried |
|---|---|---|
| every call of Lake | a `lakefile.lean`: it is elaborated, or its kept `.lake/config/<name>/lakefile.olean` is loaded when hash, platform and Lean fit | elaborated: yes; kept file: read only |
| every call | another configuration than the audit reads: the **manifest** names the folder and the file (`dir`, `configFile`), and so does `.lake/package-overrides.json`. With `lakefile.toml` files only, `"configFile": "other.lean"` runs | yes, all three |
| every call, for a package from git | `git rev-parse` and `git diff` in the package. The `.git/config` that came with it can name a program (`core.fsmonitor`) | yes |
| a call without a manifest, and `lake update` | clones what is missing, reads each configuration, then runs the `post_update` hooks of all packages. mathlib fetches its cache in such a hook | read; the clone was seen |
| `lake update` | may write `lean-toolchain` and start another Lake through elan | read |

**What T-P6-472 does with that.** The four new ways ran through the real pipeline with `required`:
- As the CLI does it (`--lake-root`): **no mark, and `bwrap` is true.** The first library is built in our own repository, and the first call of Lake in the foreign workspace is the one behind the wall. With `--project` the workspace is ours and has no foreign configuration.
- With both libraries in one foreign workspace, as only the rows of T-P6-472 have it: **the mark is there, and the report says `bwrap`.** No command reaches this, but the pipeline allows it.
- So the sentence that a `lakefile.lean` runs before the wall is up is true of that second arrangement only. In the first, `lakefile.lean` and a hook left no mark under `auto`, where the run said "none", and `required` refuses it without need. That errs on the safe side.
- A missing package fails today already where there is a wall, since there is no network behind it. Only `off`, or a system without a wall, fetches.

**Ways to fetch**

| | what is run | what stays open |
|---|---|---|
| A. `verify` never fetches. A missing package fails the step, with its name and what to do | nothing | the user's own `lake update` runs the packages with the user's rights, before `verify` and not by it |
| B. We fetch by the manifest: `git` at the full revision, `https` only, hooks, filters, submodules and the user's settings off, into a folder of ours | `git`, no code of a package | a manifest is needed. The addresses are the foreign project's, so it can make this machine ask any `https` address. mathlib without its cache builds for hours. Not tried |
| C. `lake update` behind the wall with the network open | configurations and hooks | they read the packages and can send what they read. No wall in the sense of T-P6-472 |

**Recommendation**
1. One rule in the pipeline instead of a search for bad configurations: **Lake is never called outside the wall in a workspace that is not ours.** A target says which workspaces are ours; every other call goes behind the wall, or there is no wall and the report says so. It covers manifest, overrides, `git` and hooks without naming them. `configurationRuns` goes. A `lakefile.lean` is still refused by the audit, and the report may then say `bwrap`.
2. The audit reads the packages that Lake used, from the manifest and the overrides, or refuses a manifest that names another folder or file than the `lakefile.toml`. Today it can judge the sources of another package than the one that was built.
3. **A** for fetching. It takes nothing away where there is a wall. **B** is a task of its own when a real project needs it. **C** not at all.
4. **T-P6-474 with the same wall, in a slice of its own.** The wall already allows a second call that sees what the first one wrote. So the reader of the compiled files can run in the same layer after the build, and only its answer comes out, as data that a program of ours checks. Then no compiled file has to leave the wall. 1 to 3 do not wait for it, and it has its own open question: the form of that data and its cost on a large library.

**Not tried:** the kept `lakefile.olean`, B in any form, a real mathlib workspace, the times. The rows and the times of the criteria come with the build.

### 2026-12-29T00:32Z · obj-O1 · what is left after T-P6-515
T-P6-515 did most of it: `verify` writes every lakefile and manifest itself, fetches nothing, names a missing package and refuses a `lakefile.lean`. Left was the repository without `--root`. `analyze` took the nearest folder with a lakefile above the working directory, `verify` and `drt` took `.`; Lake then ran the `lakefile.lean` of others with the rights of the user (tried with a harmless mark). The new rule: without `--root` it is the repository that the program belongs to. The coordinator: this lands without waiting for T-P6-517.

### 2026-12-29T00:52Z · obj-O1 · in-progress → review
- **Rule:** without `--root`, the repository is the one that the program belongs to (`defaultRepositoryRoot`), for `analyze`, `verify` and `drt`. None is looked for around the working directory.
- **What it closes:** a command started in a folder of others called Lake on that folder, which ran its `lakefile.lean` and the program that its `lean-toolchain` names, with the rights of the user; its `TsLean` said what a theorem means.
- **Lost:** a second checkout of ts-lean is no longer taken because the command is started in it: it needs `--root`. `drt` started elsewhere writes its report into the repository of the program (`docs/cli.md`).
- **Spec:** CCR-EL-505, EL-COMP-010 and EL-COMP-013 §1.2. Texts: `docs/cli.md`, `docs/getting-started.md`, the help of the three commands.
- **Base:** T-P6-588 (46a011209), so that both land as one branch.
- **Read by a868d9042a7000864 at 66ed0e069:** no way through; five more trials with the real program, no mark. `oracle-build.test.ts` 36 of 36.
- **Open:** the wide run and four mutants (one for each command, one for the rule); the entry gets their result.

### 2026-12-29T00:56Z · obj-O1-rev-430 · review → done (head 89c60e81f)
- **Did:** read the four commits on T-P6-588 and every place of the CLI that starts Lake or takes a folder from the working directory. No code changed by me.
- **Acceptance:** all but the last. A package with a `lakefile.lean` and one that is not there are refused by name since T-P6-515, so no report says `bwrap` for them; the criterion is met in that form. The times of a first and a second run, before and after, are in the entry of T-P6-515; this change builds nothing more. "`pnpm check` exits 0": deferred to the sentinel (§9.2).
- **Tree:** 6f53ecc7731c3ef2e4d394b75296dafb575488e4
- **Probes:** with the real program and the real Lean, started in a folder of others whose `lakefile.lean` makes an empty file. On b579a5091 `analyze --project`, `verify --project` and `drt` each left the file; `verify` of the corpus ended with exit 2 before that. On 66ed0e069 none of the four did. Five more on 66ed0e069, no file: a required package with a `lakefile.lean`, a package that is not there, and a project that brings its own `.reports/tsl/verify/workspace` with a `lakefile.lean`, as a link to such a folder, or with a manifest and an override that name another configuration.
- **Mutants:** the sources of b579a5091 under the new tests: the four rows and the one of the nearest folder are red. The author's four mutants had not run when this was written.
- **Commands:** `tsc -p packages/tsconfig.json` 0 and analyze, verify, main, drt-gate, lean-toolchain 294 of 294 on 59278a760 (the same program files but for `wall.ts` of T-P6-588); oracle-build and package-copy green on 89c60e81f.
- **Not run:** whole suites, `pnpm check`, step 89. T-P6-588 has a review of its own; I read its change of `wall.ts` only.
- **Valid for:** one move, if `git range-diff` shows only "=".
- **Baseline-only:** none. **Regenerated artifacts:** none. **Flakes:** none seen.
- **Next:** the gate, together with T-P6-588.

### 2026-12-29T01:11Z · obj-O1 · after the approval: the wide run and the mutants
- **Wide run on 92a92f838:** 1351 of 1352 in 19 files. Red: `tests/drt-mutation-key.test.ts`, the list of files in the harness of the differential tests that name their own place (`import.meta`), where a module could be loaded unseen by the key. `oracle-build.ts` is new there. It loads no module: it looks for the lakefile above itself. It stands in the list now, with that reason. No program file changed.
- **Mutants:** 4 of 4 killed (one for each command, one for the rule), on 92a92f838.
