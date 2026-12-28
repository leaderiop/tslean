---
id: T-P6-472
title: "The build of a proof library is shut off where the system offers it, and what a build ran is known from what Lean elaborated: code of a library can stay behind and replace the report, and a macro runs code that the audit does not find"
phase: P6
lane: process
status: claimed
owner: obj-O1
claimed_at: 2026-12-28T06:06Z
size: L
priority: critical-path
depends_on: [T-P6-465]
human_gate: null
touches:
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/src/lean/kernel-audit.ts"
  - "packages/cli/src/lean/source-scan.ts"
  - "packages/cli/src/lean/audit.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/**"
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "spec/README.md"
  - "spec/components/013-tsl-report.md"
  - ".reports/tsl/verify/report.json"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-498
---

# T-P6-472 — The build of a proof library is shut off

> **Filed 2026-12-28T05:18Z under PROTOCOL §16** (O1) by obj-O2, on the coordinator's order, from the review of T-P6-465 by a23725fad9c9aea9e. It does not hold up T-P6-465, whose entry `b:proof-library-build` names both.

## Goal
Code of a proof library cannot change what `verify` reads or reports, where the system can prevent it; and the report says whether it did.

## Why
Both were run by the reviewer on T-P6-465, with every step passed and no finding:
1. A process that the build leaves behind waits for the introspection, reads the value of the run and the path of the report from `/proc/<pid>/environ`, and puts another file there: `P.fermat : False` is PROVEN.
2. `macro "go " x:doSeq : command => return ⟨.node .none \`Lean.runCmd #[.atom .none "", x]⟩` makes a `run_cmd` without its word in the source. A refused name is made with `mkIdent ("Lean.add" ++ "Decl").toName`. The audit looks for words, so it finds neither.

## Read first
- `spec/components/013-tsl-report.md` §3 *What a proof library can change*; `packages/cli/src/lean/{inspect,adapter,helper-watch,source-scan}.ts`; the rows with `GO` in `packages/cli/test/library-takes-no-part.test.ts`

## Instructions
Study first, and put the result here before anything is built.
1. **The build is shut off.** No process outlives it; it can write only its own build folder; it sees neither the value of the run nor the report. On Linux with user namespaces, for example; elsewhere at least its process group is ended (a process that calls `setsid` leaves that). The report says which of the two applied.
2. **What a build ran.** Find it from what Lean elaborated (the info trees, the kinds of the command syntax, the extensions of the compiled module) and not from words in the source, or say why that cannot be done. The library runs in the same process as the elaborator, so say what it can hide there.
3. The generated library and the programs of ours get the same look: what do they need to write and see?

## Acceptance criteria
- [ ] The study: for each way, what it stops, on which systems it is there (also in a container and on CI, where user namespaces can be off), and its cost for a build
- [ ] Rows with a real `verify` for both programs above, red before the change
- [ ] The entry `b:proof-library-build` and the spec say what applied in this run and what is still open
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T06:06Z · obj-O1 · todo → claimed
- On the coordinator's order. The study comes first and goes to the coordinator before anything is built. No branch yet; `packages/cli/src/lean/**` belongs to T-P6-465 until it lands.
