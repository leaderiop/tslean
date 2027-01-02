---
id: T-P6-898
title: "verify and report load nothing of the comparison with Node but the form of its report"
phase: P6
lane: process
status: in-progress
owner: obj-landing-2
claimed_at: 2027-01-02T15:46Z
size: S
priority: critical-path
depends_on: [T-P6-780]
human_gate: null
touches:
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/commands/report.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/pipeline/interrupt.ts"
  - "packages/cli/src/pipeline/layout.ts"
  - "packages/cli/src/pipeline/oracle-build.ts"
  - "packages/cli/src/pipeline/oracle-command.ts"
  - "packages/cli/test/analyze-lean-replay-real.test.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "packages/cli/test/drt.test.ts"
  - "packages/cli/test/effect-gate-corpus.test.ts"
  - "packages/cli/test/kept-library.test.ts"
  - "packages/cli/test/oracle-build.test.ts"
  - "packages/cli/test/oracle-is-what-its-build-made.test.ts"
  - "packages/drt/package.json"
  - "packages/drt/src/report-form.ts"
  - "packages/drt/src/report.ts"
  - "scripts/lib/gate-not-asked.mjs"
  - "tests/import-layers-cli.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-898 — A command that compares nothing with Node does not load the comparison

> **Filed 2027-01-02 under PROTOCOL §16** (O3) by obj-landing-2, by order of the coordinator. Reviewer: a91488634540f9860.

## Goal
`verify` and `report` load one small file of `packages/drt`: the names in its report. A change of how the comparison draws, runs or judges a case then ends no record of a test that only proves, and a start of `verify` is shorter.

## Why
T-P6-780 took the worker out of these commands. They still load 16 files of `packages/drt` (256 KB) for four small things: the name of the report's format, the name of a record in it, the reader of one warning, and the removal of a compile cache that only the commands with a worker fill. The time limit and the Lean toolchain that `verify` takes stand in a file that also draws literals for the comparison.

Counted from the records of three days (30 December to 2 January, 138 files of `packages/cli/test`): 48 files with 4,212 s of a full run load `packages/drt` and use nothing of it. They ran again 124 times, 16,385 s, where an earlier kept run differs in nothing but files of `packages/drt`.

## Instructions
1. The names in the report get a file and a door of their own in `packages/drt`, and its other files read them there.
2. What builds and bounds an oracle leaves `drt-corpus.ts`. The handler of an interrupt leaves `oracle-build.ts`, and the command that runs programs says itself what is removed at the end.
3. `tests/import-layers-cli.test.ts` holds it.
4. No test loses a row, and one that uses the comparison keeps it among its inputs.

## Acceptance criteria
- [ ] `verify`, `report` and `translate` load no file of `packages/drt` but that of the names; a planted import is red
- [ ] An interrupt of `analyze` and `drt` still removes the compile cache, after the runners are closed
- [ ] After a run, the records of `verdict`, `build-beside` and `library-takes-no-part` name no other source of `packages/drt`
- [ ] Processor time of a start of `verify`, before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- What `packages/translate` loads, which `verify` needs to read a program.
- The form in which the command is shipped (T-P6-897).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
