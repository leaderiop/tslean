---
id: T-P6-513
title: 'A result rests only on compiled files that this run made: a project that ships them in the folder of the generated workspace proves `double 2 = 6` of `n * 2`'
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/lean/**"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/src/node-cli.d.ts"
  - "packages/cli/test/**"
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
1. The generated workspace is made anew by each run. Never delete a file of the user: only names of our fixed list go, and only in a folder that has our lakefile; a link, or a name that is not on the list, makes the run fail and names it.
2. The compiled files of the proof library's own package at `--lake-root`: tried on main first, then the same rule.
3. The packages that a proof library requires (mathlib from its cache is the real case) get a task of their own: the report names them as trusted, or what they declare is tied to the source.
4. Measure the second run before and after; do not soften the rule for it.

## Acceptance criteria
- [ ] A row by the real command for each program that was false on main, red before
- [ ] Rows: a link, a foreign file and a folder without our lakefile are refused by name, and nothing is removed
- [ ] A row: a proof folder inside the workspace is refused
- [ ] The time of a first and of a second run, before and after
- [ ] The docs and EL-COMP-013 say that the workspace is made anew
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
