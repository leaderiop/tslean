---
id: T-P6-517
title: 'A package at `--lake-root` that did not change is not built again: a store of our own, one entry for each package, written only behind the wall'
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: M
priority: normal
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

# T-P6-517 — A package at `--lake-root` that did not change is not built again

> **Filed 2026-12-28T14:17Z under PROTOCOL §16** (O1) by obj-O1, on the coordinator's order, from the study of T-P6-515.

## Goal
A second run at `--lake-root` builds only what changed, and what it takes from an earlier run was made by us from the same content.

## Why
From T-P6-515 on each run builds every package from its sources. T-P6-515 measures what that costs with a real library of ours.

## The store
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
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
