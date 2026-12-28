---
id: T-P6-513
title: 'A result rests only on compiled files that this run made: a project that ships them in the folder of the generated workspace proves `double 2 = 6` of `n * 2`'
phase: P6
lane: process
status: claimed
owner: obj-O1
claimed_at: 2026-12-28T14:06Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/claims.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/src/lean/index.ts"
  - "packages/cli/src/lean/lakefile.ts"
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/src/lean/workspace.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/src/node-cli.d.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/verify-shipped-build.test.ts"
  - "vitest.config.ts"
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "spec/changes/CCR-EL-510.md"
  - "spec/components/013-tsl-report.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-510
---

# T-P6-513 — A result rests only on compiled files that this run made

> **Filed 2026-12-28T13:39Z under PROTOCOL §16** (O1) by obj-O1, on the coordinator's order. An edge of T-P6-316.

## Goal
A compiled file that came with a project never stands for a source of that project, neither for the generated library nor for the proof library.

## Why
On main at 87e5b9e52, with the real command: `export function double(n: number): number { return n * 2 }` and the theorem `double 2 = 6`. A clean run refuses it. The project then brings `workspace/` beside the report, with an `Index.olean` that was compiled from `n * 3` and the `Index.trace` of the true program: Lake takes the module for built, `P.t` is PROVEN, the audit is clean, the verdict is `pass`. No code of the project runs for it. The replay through the kernel does not help: what is wrong is the definition, not a proof.

## Instructions
1. What Lake made in the generated workspace is of this run. Never delete a file of the user: a link, or a name that is not on our fixed list, makes the run fail and names it.
2. At `--lake-root` the compiled files are the user's and stay: T-P6-515 builds from the sources in a folder of its own. Until then the report names the packages that were compiled before the run (the coordinator's decision of 2026-12-28).
4. Measure the second run before and after; do not soften the rule for it.

## Acceptance criteria
- [ ] A row by the real command for each program that was false on main, red before
- [ ] Rows: a link, a foreign file and a folder without our lakefile are refused by name, and nothing is removed
- [ ] A row: a proof folder inside the workspace is refused
- [ ] The time of a first and of a second run, before and after
- [ ] The docs and EL-COMP-013 say that the workspace is made anew
- [ ] Rows, two runs in a row, both pass: `--project` alone, `--project` with a proof library, `--lake-root` in a new project. The manifest that a run removes and Lake makes again is not taken for a file that was changed after the generated library was built
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
