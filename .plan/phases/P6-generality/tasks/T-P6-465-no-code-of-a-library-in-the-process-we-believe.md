---
id: T-P6-465
title: "A proof library can make `verify` report `Prf.fermat : False` as PROVEN: its syntax is active while Lean reads our own program, and replaces the lines we believe"
phase: P6
lane: process
status: claimed
owner: obj-O2
claimed_at: 2026-12-28T03:41Z
size: L
priority: critical-path
depends_on: [T-P6-429, T-P6-454]
human_gate: null
touches:
  - "packages/cli/src/lean/audit.ts"
  - "packages/cli/src/lean/compiled.ts"
  - "packages/cli/src/lean/diagnostics.ts"
  - "packages/cli/src/lean/discovery.ts"
  - "packages/cli/src/lean/helper-watch.ts"
  - "packages/cli/src/lean/index.ts"
  - "packages/cli/src/lean/inspect.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/kernel-audit.ts"
  - "packages/cli/src/lean/lakefile.ts"
  - "packages/cli/src/lean/node-lean.d.ts"
  - "packages/cli/src/lean/recorded.ts"
  - "packages/cli/src/lean/scenario.ts"
  - "packages/cli/src/lean/source-scan.ts"
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/src/lean/version.ts"
  - "packages/cli/src/lean/workspace.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/tsir/src/node-crypto.d.ts"
  - ".reports/tsl/verify/report.json"
  - "docs/cli.md"
  - "packages/cli/src/report.ts"
  - "packages/cli/test/**"
  - "scripts/check-lean-axioms.mjs"
  - "scripts/lean-scenarios.mjs"
  - "docs/getting-started.md"
  - "spec/README.md"
  - "spec/components/013-tsl-report.md"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-492
---

# T-P6-465 — No code of a library runs in the process whose output is believed

> **Filed 2026-12-28T03:41Z under PROTOCOL §16** by obj-O2, on the coordinator's order. Found by a23725fad9c9aea9e in the review of T-P6-424; it is older than that task. **A known false result until this lands.**

## Goal
What `verify` states about a proof library is read by a program that runs no code and uses no syntax of that library, and reaches us on a channel that Lean's messages do not share.

## Why
The introspection program begins with `import <proof library>`. One `macro_rules` of the library for `m!"…"` replaces the lines `TSL_THEOREM …` and `TSL_KERNEL …` of our program, and `verify` reports `Prf.fermat : False` as PROVEN with all five steps `pass`.

## Read first
- `packages/cli/src/lean/{introspect,kernel-audit,audit,toolchain}.ts`; `spec/components/013-tsl-report.md`; ADR-EL-013

## Instructions
1. Our programs are read with the syntax of Lean and TsLean alone and load the libraries as data (`importModules`, `loadExts := false`). No initializer, no extension with effects, no `#eval` of a library runs there. Show for each what happens with a library that has them.
2. The lines we believe go to a file of our own, with a value that only this run knows and a closing line. That is the second lock, not the first.
3. The whole class: list each place where text that Lean prints becomes a statement of ours with a library or a generated module imported (introspection, both audits, `gaveUpIn` of T-P6-448, the DRT oracle, the scripts of the check, the corpus report). Can the imported library change it? Repair it here, or name it.
4. The spec and the report say what `verify` promises against a dishonest library, and what not: building a library runs its code on the machine.

## Acceptance criteria
- [ ] With a real `verify` from the command line: the reviewer's program; a forged `TSL_KERNEL`; a notation that shadows a word of our program by accident; an `initialize` that prints; a library that is right and uses heavy syntax, which goes on working
- [ ] A library whose module has the name of a toolchain module does not take its place in our programs
- [ ] The list of instruction 3 is in the handoff, each place with its answer
- [ ] The reports of the corpus, the proofs and the foreign projects do not change, or each change is named with its reason
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T03:41Z — obj-O2 — claim
- Base: T-P6-429 on T-P6-454. It lands right after them; T-P6-424 is rebased on it. T-P6-427 waits. Reviewer: a23725fad9c9aea9e.
