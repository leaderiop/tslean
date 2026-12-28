---
id: T-P6-419
title: "The kernel audit takes 6 s for a project with no declarations to replay, paid by every ts-lean verify: it costs what it audits, and finds exactly what it finds today"
phase: P6
lane: process
status: claimed
owner: obj-O2
claimed_at: 2026-12-27T20:20Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "spec/changes/CCR-EL-461.md"
  - "docs/getting-started.md"
  - "lean/TsLean.lean"
  - "lean/TsLean/Object.lean"
  - "lean/TsLean/Tests.lean"
  - "lean/TsLean/Tests/ProofTactics.lean"
  - "lean/TsLean/Value.lean"
  - "packages/cli/src/lean/audit.ts"
  - "packages/cli/src/lean/kernel-audit.ts"
  - "packages/cli/src/pipeline/locate.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/axiom-audit.test.ts"
  - "packages/cli/test/fixtures/lean/**"
  - "packages/cli/test/lean-audit.test.ts"
  - "packages/cli/test/missing-lean-import.test.ts"
  - "proof/TsLeanProofs/SimplifyPolicy.lean"
  - "scripts/check-steps/50-lake-tslean.mjs"
  - "scripts/gen-lean-tokens.mjs"
  - "scripts/lib/tslean-imports.mjs"
  - "spec/README.md"
  - "spec/components/013-tsl-report.md"
  - "spec/process/definitions-of-done.md"
  - "tests/pipe-11-lean-run.test.ts"
  - "tests/tslean-imports.test.ts"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-461
---

# T-P6-419 — The audit costs what it audits

> **Filed 2026-12-27T19:50Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
`ts-lean verify` of a small project does not pay seconds for the constants of the toolchain.

## Why
Measured on a project with one function: of 7.8 s for the audit 5.9 s are the interpretation of the audit program, with 0 declarations replayed. Every verify pays it, in tests, check steps and for users.

Measured before a change (obj-O2): the time is not the interpretation of the audit program. It is two imports of 2,384 modules, half of them Lean's compiler, because two files of `TsLean` say `import Lean`, and the kernel replay of the 3,756 declarations of `TsLean`.

## Decision (coordinator, 2026-12-27)
- A, this task: `TsLean` imports the two parts of Lean it needs. No rule of the audit is touched. All libraries, the corpus, the foreign projects and the examples build; what a user's proof may lose is listed, documented and named by `verify`; a guard with the number of modules as a ceiling.
- B, T-P6-424, not started: the kernel replay of `TsLean` is not made again by every project.
- C, the audit as a compiled program: no.

## Read first
- `packages/cli/src/lean/kernel-audit.ts`, ADR-EL-013.

## Instructions
1. Measure which loops take the time before changing one.
2. The audit judges the same declarations and axioms.
3. Compiled instead of interpreted is allowed only if the compiled program is built from the committed source and its hash is checked.

## Acceptance criteria
- [ ] The output is byte for byte the same on the corpus, the proofs and the foreign projects
- [ ] Each kind of violation is still found: a planted `sorry`, an axiom, a changed `.olean`, `native_decide`
- [ ] Seconds before and after, for no declarations and for the corpus
- [ ] A reviewer of its own who looks at soundness only
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
