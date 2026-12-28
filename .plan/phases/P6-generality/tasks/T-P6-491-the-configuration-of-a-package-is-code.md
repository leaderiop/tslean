---
id: T-P6-491
title: 'The packages of a workspace are fetched without running them, and their configuration is read behind the wall: a `lakefile.lean` is code of the library that runs before anything is shut off'
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P6-472]
human_gate: null
touches:
  - "packages/cli/src/lean/**"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/**"
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "spec/changes/CCR-EL-505.md"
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
- [ ] The study: what Lake runs at a fetch, at the reading of the configuration and at a build, each tried with a harmless mark in a folder of the test
- [ ] Rows with a real `verify`, red before: a `lakefile.lean` of a required package that writes a mark, and one of a package that is fetched first; no mark outside, and the report says `bwrap`
- [ ] A row: a package that is missing and cannot be fetched fails the step with its name
- [ ] The rows of T-P6-472 for such packages say what holds now
- [ ] The time of a first run and of a second one, before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
