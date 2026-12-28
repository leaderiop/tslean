---
id: T-P6-515
title: 'A run with `--lake-root` builds every package from its sources in a folder of its own: compiled files that lie in the folders of the user prove a false statement'
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P6-513]
human_gate: null
touches:
  - "packages/cli/src/lean/**"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/**"
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "spec/changes/CCR-EL-511.md"
  - "spec/components/013-tsl-report.md"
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

## Instructions
Study first, and send the result before anything is built.
1. Does Lake 4.34 give this without tricks: a workspace of ours, whose packages are copies or read-only views of the sources without `.lake`, for every package, inside `--lake-root` or outside?
2. Its artifact cache in a folder of our own, outside every project, never taken from a setting or the environment of the project. Is its key made of all inputs? Can code that runs during a build write into it? Without a wall it is not shared between projects, or not used.
3. A package that is too large to build (mathlib) is named trust, by the user's own choice, never quietly.
4. If the wall is needed for the cache, say so: then it lands with T-P6-472.

## Acceptance criteria
- [ ] The study, each answer tried
- [ ] Rows by the real command, red before: the library's own package, a package by path outside the folder, a compiled file whose source belongs to no library
- [ ] A row: nothing below the folders of the user is changed by a run
- [ ] The time of a first and of a second run, before and after
- [ ] The entry of T-P6-513 about packages that were compiled before goes, or names only what the user chose to trust
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
