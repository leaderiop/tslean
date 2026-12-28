---
id: T-P6-517
title: 'What did not change is not built again, a package at `--lake-root` or the generated workspace of `--project`: a store of our own, one entry for each package, written only behind the wall'
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P6-472, T-P6-515]
human_gate: null
touches:
  - "packages/cli/src/lean/**"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/**"
  - "docs/cli.md"
  - "spec/changes/CCR-EL-512.md"
  - "spec/components/013-tsl-report.md"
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
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
