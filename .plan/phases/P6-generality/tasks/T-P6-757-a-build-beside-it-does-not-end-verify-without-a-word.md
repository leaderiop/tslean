---
id: T-P6-757
title: "A build beside it does not end verify without a word: a file that goes or changes while it reads the compiled files is said, and no verdict is given from half a folder"
phase: P6
lane: process
status: claimed
owner: obj-O7
claimed_at: 2026-12-31T02:13Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/lean/walled-build.ts"
  - "packages/cli/src/lean/build-store.ts"
  - "packages/cli/src/lean/compiled.ts"
  - "packages/cli/src/lean/built.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/**"
  - "docs/cli.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-741.md"
  - "vitest.config.ts"
  - "packages/cli/src/lean/settled.ts"
  - "packages/cli/src/lean/node-lean.d.ts"
  - "packages/cli/src/pipeline/defects.ts"
  - "scripts/check-lean-seam.mjs"
  - "packages/cli/src/lean/index.ts"
  - "packages/cli/src/commands/drt.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-741
---

# T-P6-757 — A build beside it does not end verify without a word

> **Filed under PROTOCOL §16** (O7) on the coordinator's order.

## Goal
Who runs `ts-lean verify` while something builds in the same folder gets a right verdict, or is told what happened and what to do.

## Why
- `verify` lists the compiled files under `.lake/build` and then reads each. A build in the same folder replaces files in between. Seen on 2026-12-31 with a file made to vanish at that moment, in a small project with a proof library: `TsLean/Array.olean` is gone when `copyListed` reads it, and `verify` ends with a stack trace of Node (`ENOENT`), exit code 1 and no report. Without the vanished file the same project passes.
- The marks of the compiled files (`workspaceMarks`) list and read in the same way.
- It fits the run of 2026-12-31 at 02:10:07 that ended without a report while a build was writing in that folder (T-P6-753). That this was the cause is not proven.

## Scope
1. Every place in `packages/cli/src` that lists files of a build and then reads them is found and named here. A file that is gone, or that changes while it is read, does not get out as an error of Node.
2. `verify` looks again a few times. When the folder does not come to rest it says which folder changes under it and that a build is probably running there, and ends without a verdict and without a report, with the exit code of a run that has no result (5). Exit code 1 says that the verdict is `fail`; today a crash has it too.
3. A file that is half written when it is copied counts like one that vanished: what was read fits together, by the hashes in the traces of the builds (T-P6-615), or there is no verdict.
4. Any unexpected error of `verify` ends with a message and exit code 5, or 4 when it is one of ts-lean itself, not only this one. No report or digest of an earlier run stays at the path that was given, where a caller could take it for the new answer. A usage error leaves it; a missing Lean does not (coordinator).

## Acceptance criteria
- [ ] A row: a compiled file vanishes once between the listing and the reading; the verdict is the one without it.
- [ ] A row: files vanish each time; `verify` names the folder, ends without a verdict, and no stack trace is printed.
- [ ] A row: a compiled file is half written when it is copied; no verdict is given from it.
- [ ] The same for the marks before and after the build of the proof library.
- [ ] A row: another unexpected error, with a report of an earlier run at the path: a message, exit code 4 or 5, and no file there.
- [ ] `docs/cli.md` says what the exit codes mean.
