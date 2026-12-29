---
id: T-P6-517
title: 'What did not change is not built again, a package at `--lake-root` or the generated workspace of `--project`: a store of our own, one entry for each package, written only behind the wall'
phase: P6
lane: process
status: in-progress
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
- [ ] A row by the real command: the second run builds no package that did not change, and the report is the same byte for byte
- [ ] Rows: a changed file, a changed package that it requires, and another toolchain each give a new build
- [ ] Rows: code of a package that writes into the store, or into the build folder of another package, changes no entry of another package
- [ ] A row: without a wall the store is neither read nor written
- [ ] The time of a first and of a second run, before and after, on the library that T-P6-515 measured
- [ ] tempo and qadi with `--project`: the second run meets the goal in both times, the first is not slower; three measurements each, before and after, at the same load
- [ ] Rows with `--project`: a changed source, a changed option, another TsLean and a changed import each give a new build; a compiled file in the workspace of the project, with a trace that fits, is not used
- [ ] Rows for the entry (the coordinator, 2026-12-28): a changed dependency, a changed or broken entry, two runs at once, a run stopped in the middle; each gives a build or a right use, never a wrong one
- [ ] A row: a build sees what its key covers, the machine, time and chance, and nothing of the project or its path: a package whose code writes `/proc/1/cmdline`, `mountinfo` and the mode of its own source into a definition gives the same text for two projects at two paths, but for the name of the folder of the run
- [ ] A row: `R` gives another definition in each build and always the same `.hash`; when its entry is made again, `P` is built again
- [ ] Rows: a compiled file of a module that the package does not have, a link, an entry under the name of another key: no entry is written, and none is used
- [ ] Rows: a run that trusts foreign code without a wall writes no entry and empties the store; a run beside it takes nothing from it
- [ ] A row: the store stays under its bound, and the entry used longest ago goes first
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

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
