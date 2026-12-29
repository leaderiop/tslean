---
id: T-P6-636
title: "`drt`, `analyze` and `check-lean-axioms` believe no compiled file that its build did not make"
phase: P6
lane: evidence
status: claimed
owner: obj-O7
claimed_at: 2026-12-29T17:19Z
size: S
priority: critical-path
depends_on: [T-P6-615, T-P6-635]
human_gate: null
touches:
  - "docs/cli.md"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/lean/built.ts"
  - "packages/cli/src/lean/compiled.ts"
  - "packages/cli/src/lean/index.ts"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/pipeline/oracle-build.ts"
  - "packages/cli/src/pipeline/steps.ts"
  - "packages/cli/test/lean-compiled-files.test.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "packages/cli/test/oracle-is-what-its-build-made.test.ts"
  - "scripts/check-lean-axioms.mjs"
  - "scripts/check-lean-seam.mjs"
  - "spec/changes/CCR-EL-637.md"
  - "spec/components/010-smt-analyzer.md"
  - "spec/components/013-tsl-report.md"
  - "vitest.config.ts"
kpis: []
adrs: []
ccr: CCR-EL-637
evidence: []
---

# T-P6-636 — The program that answers for Lean is what its build made

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 on the coordinator's order; it belongs to objective O1 (no false result). obj-O7 takes it after T-P6-635.

## Goal
`ts-lean drt`, `ts-lean analyze` and `scripts/check-lean-axioms.mjs` say nothing that rests on a compiled file or program which is not the one that its build made.

## Why
T-P6-615 holds each compiled file that `verify` loads against the trace of its build. The others do not compare. `drt` and `analyze` ask the program `.lake/build/bin/tsl-oracle` what Lean answers, and Lake does not look at its bytes either. Shown by the reviewer of T-P6-615 (a16a6959638695214) in a small project: the program of another source in its place, `lake build` says that all is well, and the program gives the wrong answer. So `drt` can pass falsely, and a replay of `analyze` can agree or differ wrongly. `scripts/check-lean-axioms.mjs` calls `auditLibrary` without the comparison.

## Instructions
1. The hash of the program is in its own trace. Compare it before the program is asked, and say in `drt` and `analyze` which folder to remove. Never go on.
2. The program can also be wrong because it was linked from a wrong file that is right again now. Look at what the trace of a program holds before anything is built. For the trace of a module T-P6-615 looked: it holds the hash that Lake believed, not that of the bytes, so nothing is found there.
3. `check-lean-axioms` compares what `auditLibrary` loaded, as `verify` does.
4. Measure the price in processor time.
5. `docs/cli.md` says since T-P6-615 that only `verify` compares; change that.

## Acceptance criteria
- [ ] Rows: another program in the place of `tsl-oracle`, for `drt` and for `analyze`; another `.olean`, for `check-lean-axioms`. Each ends with an exit code that is not 0 and names the folder.
- [ ] A planted mistake that takes each comparison out is found by a row.
- [ ] The price is in the handoff log.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
