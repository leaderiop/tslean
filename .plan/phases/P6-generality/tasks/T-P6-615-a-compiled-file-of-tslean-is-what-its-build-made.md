---
id: T-P6-615
title: "verify compares each compiled file of TsLean that it loads with what the build of that file wrote down"
phase: P6
lane: evidence
status: claimed
owner: obj-O7
claimed_at: 2026-12-29T15:03Z
size: S
priority: critical-path
depends_on: [T-P6-614]
human_gate: null
touches:
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/src/lean/compiled.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/lean-compiled-files.test.ts"
  - "spec/changes/CCR-EL-629.md"
  - "spec/components/013-tsl-report.md"
  - "tests/source-rows-guard.test.ts"
kpis: []
adrs: []
ccr: CCR-EL-629
evidence: []
---

# T-P6-615 — A compiled file of TsLean is what its build made

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 on the coordinator's order; it belongs to objective O1 (no false result). obj-O7 does it after T-P6-614.

## Goal
`ts-lean verify` says nothing that rests on a compiled file of TsLean, or of another module of ours that it loads, which is not the file that its build made.

## Why
Lake does not look at a compiled file again. One byte of an `.olean` changed after the build: `lake build` says that all is well, also with `--rehash`, because it believes the `.hash` file beside it (measured at T-P6-614, Lean 4.34.0). A theorem about `f` is about the `f` of that file.

## Instructions
1. For each module of ours that the run loads: the hash of the bytes (Lake's own function: MurmurHash64A of the bytes with the seed 11, then mixed with 1723; written and compared with 222 files at T-P6-614) is the one in the trace of its build. Only what a run loads has to be hashed.
2. Where they differ: refuse, or build that module again. Never go on.
3. Measure what it costs for each `verify`, in processor time.
4. The spec says plainly what this covers: damage and stray changes. It does not cover somebody who writes both the file and its trace.

## Acceptance criteria
- [ ] Rows: a byte changed, a file cut short, a file of another module in its place. Each ends in a refusal or in a new build.
- [ ] A planted mistake that takes the comparison out is found by a row.
- [ ] The cost is in the handoff log.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
