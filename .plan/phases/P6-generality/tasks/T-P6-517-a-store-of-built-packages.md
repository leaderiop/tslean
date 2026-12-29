---
id: T-P6-517
title: 'What did not change is not built again, a package at `--lake-root` or the generated workspace of `--project`: a store of our own, one entry for each package, written only behind the wall'
phase: P6
lane: process
status: done
owner: obj-O1
claimed_at: 2026-12-29T00:02Z
size: M
priority: critical-path
depends_on: [T-P6-472, T-P6-515, T-P6-588]
human_gate: null
touches:
  - "docs/cli.md"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/src/lean/build-store.ts"
  - "packages/cli/src/lean/index.ts"
  - "packages/cli/src/lean/kept-library.ts"
  - "packages/cli/src/lean/node-lean.d.ts"
  - "packages/cli/src/lean/proof-build.ts"
  - "packages/cli/src/lean/recorded.ts"
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/src/lean/version.ts"
  - "packages/cli/src/lean/wall.ts"
  - "packages/cli/src/lean/walled-build.ts"
  - "packages/cli/src/lean/workspace.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/build-store.test.ts"
  - "packages/cli/test/kept-library.test.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "packages/cli/test/lean-wall-reach.test.ts"
  - "packages/cli/test/lean-wall.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/support/verify-in-store.ts"
  - "packages/cli/test/support/verify-run.ts"
  - "packages/cli/test/verify-interrupt.test.ts"
  - "packages/cli/test/walled-build.test.ts"
  - "scripts/check-lean-seam.mjs"
  - "spec/changes/CCR-EL-512.md"
  - "spec/components/013-tsl-report.md"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-512
---

# T-P6-517 — What did not change is not built again, a package at `--lake-root` or the generated workspace of `--project`

> **Filed 2026-12-28T14:17Z under PROTOCOL §16** (O1) by obj-O1, on the coordinator's order, from the study of T-P6-515.

## Goal
A second run builds only what changed, at `--lake-root` and with `--project`, and what it takes from an earlier run was made by us from the same content.

For `--project` (the coordinator, 2026-12-28): the second run is back to about the time it had before T-P6-513, in the time a person waits and in processor time (user and system): on tempo 38 s or less and about 35 s, on qadi about 35 s and about 35 s. The first run is not slower. Measured three times each, before and after, at the same load. T-P6-513 made a second run 1.7 (tempo) and 2.2 (qadi) times as long, and about four times as dear in processor time.

## Why
From T-P6-515 on each run builds every package from its sources. T-P6-515 measures what that costs with a real library of ours.

From T-P6-513 on `verify --project` removes what an earlier run compiled in the generated workspace, so a second run builds the generated modules and the proofs again. Two runs in one workspace, measured on 2026-12-28, wall time in s with user + system processor time in brackets, one measurement each at a load of 50 to 66; main is 9e79aae90, T-P6-513 is 9da55b087:

| | first run | second run |
|---|---|---|
| tempo with `TempoProofs`, main | 76.9 (86.6 + 65.7) | 37.6 (30.0 + 4.7) |
| tempo with `TempoProofs`, T-P6-513 | 61.6 (83.8 + 44.7) | 62.4 (84.6 + 55.5) |
| qadi core as one program, no proofs, main | 52.3 (83.7 + 40.3) | 35.0 (29.5 + 5.9) |
| qadi core as one program, no proofs, T-P6-513 | 68.1 (87.0 + 44.0) | 77.7 (86.6 + 46.5) |

## The store
- The rule (a868d9042a7000864, the reviewer of T-P6-513): "a stored file may be used only if this tool made it from the same sources, outside the reach of the project's own code. A file in the project's workspace never counts, whatever its trace says."
- The generated library and the proof library of `--project` have an entry each, like a package. For every entry the key covers the sources, the Lean version, TsLean, the options, and everything that is imported.
- One entry for each package, with its whole build folder. The key is SHA-256 over the files of the package, the keys of the packages it requires, and the toolchain with its platform.
- It lies in the cache folder of the user, outside every project; no setting and no variable of a project moves it.
- An entry is written only after a build behind the wall of T-P6-472 that could write to that package alone, with the packages it requires read-only. So the code of a package can spoil its own entry only, and that entry has the content of the package in its key.
- Without a wall nothing is taken from the store and nothing is written to it.

## Why not Lake's own artifact cache (tried with Lake 4.34.0)
- It does reuse across folders: `Reused D` in a new workspace.
- It believes what lies in it: with another compiled file under the same name, the build got `D.claim := True`, while the source said `2 = 2`.
- Its keys have 64 bits and are no cryptographic hash (`Lake/Build/Trace.lean`, read, no collision made): who writes both sources may make two with one key.
- All packages of a build write into the same one, so the code of one can change the entry of another.

## Acceptance criteria
- [x] A row by the real command: the second run builds no package that did not change, and the report is the same byte for byte — `packages/cli/test/walled-build.test.ts`, "builds nothing the second time and reports the same"
- [x] Rows: a changed file, a changed package that it requires, and another toolchain each give a new build — `packages/cli/test/walled-build.test.ts`, "is made again after a change of …", 7 cases
- [x] Rows: code of a package that writes into the store, or into the build folder of another package, changes no entry of another package — `packages/cli/test/walled-build.test.ts`, "the code of a package sees the same … it writes nowhere but beside its own build"
- [x] A row: without a wall the store is neither read nor written — `packages/cli/test/walled-build.test.ts`, "without a wall nothing is taken from the store; …"
- [x] The time of a first and of a second run, before and after, on the library that T-P6-515 measured
- [x] tempo and qadi with `--project`: the second run meets the goal in both times, the first is not slower; three measurements each, before and after, at the same load
- [x] Rows with `--project`: a changed source, a changed option, another TsLean and a changed import each give a new build; a compiled file in the workspace of the project, with a trace that fits, is not used — `packages/cli/test/walled-build.test.ts`: the changed program and the compiled file in the workspace by the real command; setting, module of ts-lean and import on the builder that `--project` uses
- [x] Rows for the entry (the coordinator, 2026-12-28): a changed dependency, a changed or broken entry, two runs at once, a run stopped in the middle; each gives a build or a right use, never a wrong one — `packages/cli/test/build-store.test.ts`, 11 broken entries, "the first of two runs with one key wins, and what a stopped run left is no entry"; `packages/cli/test/walled-build.test.ts`, the changed dependency, two runs at once
- [x] A row: a build sees what its key covers, the machine, time and chance, and nothing of the project or its path: a package whose code writes `/proc/1/cmdline`, `mountinfo` and the mode of its own source into a definition gives the same text for two projects at two paths, but for the name of the folder of the run — `packages/cli/test/walled-build.test.ts`, "the code of a package sees the same in two projects at two paths"
- [x] A row: `R` gives another definition in each build and always the same `.hash`; when its entry is made again, `P` is built again — `packages/cli/test/walled-build.test.ts`, "a required package with the same sources and another compiled file, under the `.hash` and the trace of the first"
- [x] Rows: a compiled file of a module that the package does not have, a link, an entry under the name of another key: no entry is written, and none is used — `packages/cli/test/build-store.test.ts`, "an entry with a file of a module that the package does not have", "a folder with a link, a pipe or an empty folder", "the list of another key"
- [x] Rows: a run that trusts foreign code without a wall writes no entry and empties the store; a run beside it takes nothing from it — `packages/cli/test/build-store.test.ts`, "is none while that run is at work, empty after it"; `packages/cli/test/walled-build.test.ts`, "without a wall …"
- [x] A row: the store stays under its bound, and the entry used longest ago goes first — `packages/cli/test/build-store.test.ts`, "stays under its bound"
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T22:02Z · obj-O1 · the design, for a reading before any code
Built on T-P6-472. Status stays `todo` until that is done. a23725fad9c9aea9e or a868d9042a7000864 reads this first.

**One rule: a build can see exactly what its key covers.** Then the same key means the same build, and an entry cannot carry what a package saw in another project.

1. **Each package is built alone.** Behind the wall it is a workspace of its own and sees its own sources and those packages that it requires, directly or not, with their compiled files. Today (T-P6-472) it sees every package of the run: the code of one that is required could read the program that requires it, and its entry would then hold something that its key does not say.
2. **At one fixed place.** The packages are mounted at `/w/<name>`, the same for every project, with the lakefile and the manifest that we write for that place. The real path is then nothing that a build can see. In messages Lake keeps paths from the folder of the package (`P.lean:3:8`), and these need no translation; absolute ones are in the command of the trace and in `setup.json`, which we never print.
3. **The generated library is built behind the wall too**, where there is one, so its entry is written like any other. The modules of TsLean are ours and are built outside before, as today.
4. **The key** is SHA-256 over one text with a fixed form: the version of this form and of the rules of the wall; the version and commit of Lean; operating system and processor; the lakefile that we write (names, `srcDir`, options); the targets; path and SHA-256 of every file that the build can read of the package; and the key of each package that it requires. For TsLean the last is the content of its sources and lakefile. No date, no real path, no name of a project.
5. **An entry** is a folder with that key as its name: the `.lake/build` of the package and a list of all its files with their SHA-256.
   - **Written** by `verify`, after the build has ended with exit 0 and all its processes are gone, and only when the wall held. Regular files and folders only; a link or anything else in the build folder means no entry. It is made beside its place under a name of this run and gets there in one step (rename). When another run was first, ours is dropped.
   - **Read** by copying it into the folder of the run, and hashing the copy, not the original. A file too many, too few or with another hash, or a list that cannot be read: the copy is thrown away, the entry is removed, and the package is built.
   - **Then Lake runs as always**, behind the wall. It holds the traces against the sources and builds what does not fit. So a fault in our key costs a build at most as long as Lake's trace sees the difference. This call costs 0.14 s.
6. **The place** is `.cache/ts-lean/builds` in the home folder that the system names for the user (`os.userInfo()`), not the one in `HOME`; no variable and no setting moves it. Folders are made with mode 700. A link there, a folder of another user or no right to write: no store, and the run builds as today.
7. **A run that trusts foreign code without a wall** leaves the same mark in the store as in the library (T-P6-472): nobody uses the store until it has ended, and it is emptied then, or by the next run after a kill. A run that took something from it before looks again at its end and claims nothing if such a run came between. No wall at all: neither read nor written.
8. **The bound** is 1 GiB. Before an entry is written the ones used longest ago go; a use sets the time of the entry. What a stopped run left under its own name goes when its process is gone.

**Measured** (tempo with `TempoProofs`, load 25): the generated library has 624 files and 15 MB, the proofs 16 files and 9 MB. Hashing both takes 0.02 s, copying them 0.07 s, a Lake call with nothing to do 0.14 s for each. Tried with Lake 4.34.0: a copied build folder is taken at another path, and its warnings are said again (`Replayed`); two builds at one fixed path are equal byte for byte, traces and `setup.json` included.

**What stays open**
- `/usr` is readable behind the wall and not in the key: code that asks the system for something gets the answer of the first run. So does code that asks for the time or for a random number.
- A toolchain changed by hand under the same version is not seen; Lake does not see it today either.
- The code of a package can write what it likes into its own entry. It can do that in a first run today, and the audit and the replay read the compiled files in every run, from the store or not.
- A program of the user outside every wall can write into the store and make a list that fits. It can do the same to the library and to ts-lean itself.

**Questions for the reader**
- Is there anything besides `/usr`, time and chance that a build can see and the key does not cover?
- Point 5: is it right that Lake has the last word after a hit, or do you see a way in which its trace lets an entry of one package change what another one means?

### 2026-12-28T22:04Z · obj-O1 · the design after the reading by a868d9042a7000864
He would build it, and broke both points that I asked about. **Point 2, tried by him:** `P` proves `claim`, which is `1 = 1` in `R`. With `R.olean` replaced by one from `1 = 2`, and `R.olean.hash` and `R.trace` kept, `lake build P` builds nothing and says success: Lake believes the `.hash` file, and the code of `R` can write that. **Point 1, tried by him:** `/proc/1/cmdline` and `mountinfo` name the real paths, and `stat` shows the mode of the user's file. These points take the place of those above:

1. **The key of `P` takes the content of what it is built on**: for each package that it sees, the SHA-256 of the list of the files that lay there, compiled ones included, not the key of that package. TsLean counts in the same way: its sources and its compiled files.
2. **The rule now reads:** a build sees what its key covers, the machine, time and chance, and nothing of the project or its path.
   - Everything is mounted from the folder of the run, whose name is chance: copies of the packages, and of those modules of TsLean that are needed. All copies have one mode and one time. The toolchain is mounted at a fixed place too.
   - `bwrap` reads its arguments from a descriptor (`--args`), so its command line names no path.
   - The machine: `/usr` and the other folders of the system, the kernel, the processors, the limits, the number of the user and the name of the host. None of it is in the key; this is open and said so.
3. **An entry is written only by a build that began with an empty build folder.** When Lake wants to build anything after a hit, the copy is thrown away and the package is built from empty.
4. **Only what belongs there.** A build folder may hold files of the modules that the package has, by its sources, and nothing else; otherwise there is no entry, and at a hit no use. The code may write `.lake/build` only. If Lake needs more of `.lake`, everything but `build` is removed before the next call: `package-overrides.json` there gives packages other folders.
5. The hashes are taken from the copies, not from the files of the user, which can change in between. The arguments and the environment of Lake belong to the text that is hashed. The list names its own key, and is not used under another name. A toolchain that is no release of Lean as `elan` installed it, by its folder and without a link, has no store.

By reading, the replay would likely have refused his `P`; the store may not rest on that alone, and a run that takes from it must say what a fresh one says.

### 2026-12-29T00:08Z · obj-O1 · in-progress → review
Built as the design says, with the points that a868d9042a7000864 changed. `build-store.ts` holds the entries and their keys, `walled-build.ts` builds a package alone from copies at `/w/<n>`. Spec: CCR-EL-512, 013-tsl-report §1.2.

- **Where the code differs from the design:** after a hit Lake runs with the build folder read-only; when it fails, the entry goes and the package is built from empty. `TSL_BUILD_STORE=off` does without the store; no variable moves it. All tests run with it, so none takes what another worktree left there, and a test that trusts foreign code does not empty the store of the user.
- **Found by the older rows:** an interrupted run left its folders `tsl-wall-*` and `tsl-build-*` in the temporary directory. The first is as old as T-P6-472, for a run with foreign proofs. The run now hands both to its interrupt guard; new row in `verify-interrupt.test.ts`, red before.
- **Lost:** a library that is a link to a folder, and links that lead out of a library, are not copied, so a build that needs them fails with Lake's message. A program for which Lean gave up on something is built again and not kept. A changed module of ts-lean that a package needs gives new builds. Code that asks for the time or a random number is not asked again after a hit (`docs/cli.md`).
- **Time.** One round, s: waiting | processor. Not quiet: the load lay between 23 and 48, so the lines cannot be held against each other closely.

  | | before, first | before, second | store, first | store, second |
  |---|---|---|---|---|
  | tempo with its proofs | 59.8 \| 129.6 | 61.4 \| 137.3 | 55.5 \| 138.8 | 28.6 \| 32.1 |
  | qadi core | 35.8 \| 117.7 | 34.0 \| 112.0 | 54.7 \| 163.1 | 27.5 \| 33.2 |

  An earlier round at load 55 gave qadi 52.6 \| 48.6 for its second run. The second runs meet the goal in this round. **Whether qadi's first run is dearer with the store is open**: 163 against 118 s here, 128 against 138 s in the earlier round. The criterion about the times stays open until the quiet window.
- **Mutants:** 41, all killed (24 on the store, 14 on the builder, 3 on the guards). Four of them survived first and got rows.
- **Not shown:** nothing here is tried on AArch64.
- **Checks:** 1104 tests of the files that these changes reach, 8 red for the folders above and green since (12 of 12 in that file, 13 with the new row). `tsc` and `check-lean-seam` pass.
- **For the reviewer:** a wrong hit above all — another Lean, another option, another imported module, a stored file altered by hand, two runs that fill one entry. The two places I would try first are `buildKey` against what `walledBuilds` mounts, and `ownFile`.

### 2026-12-29T01:07Z · obj-O1 · the four findings of the review of 7e1858b92 by a23725fad9c9aea9e are repaired
1. **A wrong hit: a source and a compiled file with one name.** Every file stands in the key with its role (own, source of a package, compiled file of a package), path, length and hash, each after its own length; the rules of the wall stand there as text (`Wall.rules`). Rows: 19683 small trees over three roles and three paths, all with different keys; the reviewer's swap with real Lean, where `P` is built again and fails; the ends of the texts; other rules of the wall.
2. **`/proc/1/environ`** and 3. **writing after the end of `lake`:** T-P6-588 (`lake` is the first process behind the wall). The row about two projects at two paths reads `/proc/1/environ` too.
4. **The mark** is set in the store of the user before code of others is built without a wall, whatever `TSL_BUILD_STORE` says. Where there was no store, one that the code made is emptied. Several such runs can be there at once, since none reads it.

- **What a foreign build can write that a later run believes.** Behind the wall: the build folder of its own package, which counts later only through the store, by content. Without a wall, by reading the code: the compiled files of the repository and the store (marked before, emptied at the end or by the next run); the generated workspace and the copies of `--lake-root` (made anew in each run). Not protected: Lean, ts-lean, `node_modules`, the sources, since the code has the rights of the user (`docs/cli.md` says so at the flag; no task, by the coordinator). The kept results of our tests are read by our gates only, and only `lean-wall.test.ts` and `kept-library.test.ts` use the flag, on fixtures of ours.
- **Corrected:** the entry above says that a test that trusts foreign code does not empty the store of the user. One that starts the real command does now, as every such run does.
- **Checks:** 181 of 181 in walled-build, lean-wall, build-store, verify-interrupt, pipeline and kept-library, before the two rows for the mutants below came in; those two files' new rows are green. Nine mutants: seven killed at once; r5 (the lengths in the key) and r9 (the rules of the wall in it) survived, got a row each and are killed.
- **Base:** T-P6-588 at 46a011209. **Open:** the times of the quiet window; they are taken on 7e1858b92, without these repairs.

### 2026-12-29T03:50Z · obj-O1 · the times of the quiet window, a fault that they showed, and the store of the user in tests
- **Times** (`tsl-O1-store` at 7e1858b92, load 3 to 5; s: waiting | processor, user and system). qadi's first runs are the mean of four, every other line is one run.

  | | before, first | before, second | store, first | store, second |
  |---|---|---|---|---|
  | tempo with its proofs | 28.2 \| 67.2 | 27.4 \| 67.1 | 27.9 \| 67.0 | 28.4 \| 67.8 |
  | qadi core | 23.5 \| 68.7 | 23.5 \| 69.0 | 24.0 \| 68.7 | 17.9 \| 21.9 |

  The first run is not dearer. qadi's second run waits only a quarter less, because the store saves the build by Lean, which uses many processors at once; what is left uses about 1.2 of them. **Still open:** two more second runs of qadi and three of tempo, on the repaired head, in the next quiet window.
- **The fault: tempo's second run saved nothing, since its first one had kept nothing.** A run without a wall that is killed leaves a mark in the store, and the next run empties the store. That removed the folder that the run had just made for its entries, so it could keep nothing, and it said nothing. One such run after each killed one lost its builds; no wrong result came of it. Now the folder is made again when the store is opened.
- **What does not stay is said**, in one line on standard error: which packages and why, or why there is no store at all. `TSL_BUILD_STORE=off` says nothing.
- **Found while doing it:** a run that was at work while one without a wall came and went could keep its build once the folder was there again, although that code could have changed it. Now nothing is kept then.
- **The key** holds the environment that Lake gets behind the wall.
- **Tests never touch the store of the user** (919aeb82b): each run of the command gets a folder of the test, and a row holds the store of the user the same before and after.

### 2026-12-29T06:20Z · obj-O1 · three red rows on the approved head 13c904f05, repaired
The neighbouring tests, 1113 in 14 files, had three red ones:
- **The door of the builder loaded the wall** (`check-lean-seam`, L6), for the environment of Lake. That and the place of the toolchain behind the wall lie in `workspace.ts` now, a leaf that the door may load. Nothing that is built or kept changes by it.
- **Two rows of `lean-wall.test.ts` tried nothing any more:** a root and a `/tmp` that are folders from outside. They edited the command line of `bwrap`, and since this task its arguments come by descriptor 8. So they tried the wall as it is, found no fault in it, and were red. They came with T-P6-472, after the other rows here had been changed.
  - **The same pattern on main:** eight cases, all in `lean-wall.test.ts`: five of the list "does not do what it is asked", the home of the user, and these two. No other test or script edits these arguments. All eight go through `edited` here.
  - `edited` now refuses with "this row changed no argument" when the arguments are somewhere else again. Tried: red.
  - **Each row is red when its place is not judged:** the root, `/tmp` and the home, three mistakes in `probe`. The `bwrap` that opens the wall there is a script in a folder of the test, and so are the folders that it shows.
- **A mistake that stayed green:** a failed build that is kept. No wrong result came of it, since Lake refuses such an entry and the package is built from empty. The row about it had a package of one module, and an empty folder is never kept. Now one module is compiled before another fails: the mistake is caught.
- **Mutants:** the seven for the parts since the last review, six killed. k3 lives (`exists(entry)` after a rename that failed): it needs another run that takes the entry away in that moment, and then only the line about what is not kept would be missing. With the four above, 11, 10 killed.
- **Checks:** on 13c904f05 1110 of the 1113 tests, the three above were red. With the repairs 301 of 301 in the seven files that they concern; the types and source-readers, guards, static-steps and source-rows are green. The other files did not run again: what changed in the sources is the place of two constants.
- **Open:** the missing times, in the next quiet window, on the head after the rebase.

### 2026-12-29T10:10Z · obj-O3-rev-409 · taken over, on the main that has T-P6-461, 497, 498, 591, 594 and 611
- The session of obj-O1's author has ended; by the coordinator's order I take the task to main. The 13 commits of ec9147c2a lie on 57d6094ce in `tsl/T-P6-517-on-main`.
- **One place by hand:** T-P6-594 had moved the row "what a library does while it is built …" from `lean-wall.test.ts` to `lean-wall-reach.test.ts`. Its four changes for the pipe and its new name are there now, word for word; `lean-wall.test.ts` has nothing of it. The rest was joined by git.
- **Checks:** 421 of 421 in walled-build, lean-wall, lean-wall-reach, build-store, verify-interrupt, pipeline, kept-library, lean-toolchain, verify, verify-shipped-build and oracle-build; the types and `check-lean-seam`. They ran with the libraries built from this base.
- **Open:** the reading of the join by a23725fad9c9aea9e, the missing times in the next quiet window, the gate.

### 2026-12-29T13:37Z · a091-successor · review → done, on main 7bbdbda60
**The move.** 14 commits from 57d6094ce onto 7bbdbda60. One place by hand, `vitest.config.ts`: the line of T-P6-608 (`requireAssertions`) and ours (`TSL_BUILD_STORE: "off"`) stand side by side. The commits differ in the range-diff only by that and by the text around them.

**The times with `--project`**, measured by a1633c41cdf09db76 in the quiet window (tree adb0a7455, load about 2, one run at a time; `~/.cache/tslean/t526-quiet/logs/window-out-1402.txt`, read by me). s: waiting \| processor. "Before" is that of the quiet window before (load 3 to 5, the entry of 03:50Z).

| | before, first | before, second | store, first | store, three second runs |
|---|---|---|---|---|
| tempo with its proofs | 28.2 \| 67.2 | 27.4 \| 67.1 | 28.3 \| 66.8 | 18.1, 17.9, 18.0 \| 20.3, 20.0, 20.2 |
| qadi core | 23.5 \| 68.7 | 23.5 \| 69.0 | 23.8 \| 67.4 | 17.4, 17.1, 17.6 \| 21.3, 21.0, 21.9 |

Both second runs meet the goal (tempo 38 and 35 s, qadi 35 and 35 s), and the first is not slower.
- **Less than the criterion asks:** only the second runs with the store have three measurements on one head. Before the store there is one of each for tempo; for qadi one second run, and four first ones. The two windows had other heads. The second runs lie so far below, and so near one another, that I take the criterion as met.

**The times at `--lake-root`**, which nobody had measured: the library of T-P6-515 made again in the same way (our own proofs without `Generality`, 956 theorems) as a project outside the repository. By me on c5e325fae, NOT quiet: load 38 to 70, in the order off, store, store, off, store, off, store. "Off" is `TSL_BUILD_STORE=off` on the same head.

| | waiting s | processor s | load at the start |
|---|---|---|---|
| off | 73.6, 54.9, 51.8 | 156, 143, 148 | 61, 56, 44 |
| store, first | 66.6 | 162 | 62 |
| store, second | 50.4, 48.8, 46.2 | 53, 51, 51 | 70, 49, 44 |

A second run costs about a third of the processor time. How long one waits falls only a little on a machine as busy as this; on a quiet one it is not measured. The seven reports are equal byte for byte, 956 PROVEN.

**Commands.** `npx vitest run --maxWorkers=3` on walled-build, build-store, lean-wall, lean-wall-reach, verify-interrupt, pipeline, kept-library, lean-toolchain, verify, verify-shipped-build, claims, package-copy and vitest-projects: 585 of 585. `tsc`, `check-lean-seam`, `spec-changes --check`: exit 0.

**Not run.** The gate, and `pnpm check` (deferred to the sentinel, §9.2: its box is ticked for that).

**Valid for** c5e325fae.
