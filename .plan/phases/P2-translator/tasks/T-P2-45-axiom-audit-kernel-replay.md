---
id: T-P2-45
title: "`check-lean-axioms` replays the kernel: a declaration added without kernel checking passes the axiom audit today"
phase: P2
lane: lean
status: claimed
owner: omp-lean-245
claimed_at: 2026-09-30T00:00Z
size: S
priority: normal
depends_on: [T-P2-10]
human_gate: null
touches:
  - "scripts/check-lean-axioms.mjs"
  - "packages/cli/test/axiom-audit.test.ts"
  - "packages/cli/src/introspect.ts"
  - "packages/cli/src/kernel-audit.ts"
  - "packages/cli/test/verify.test.ts"
  - "scripts/check-steps/76-lake-proofs.mjs"
  - "spec/README.md"
  - "spec/invariants.md"
  - "spec/process/definitions-of-done.md"
  - "spec/components/013-tsl-report.md"
kpis: [TSL-S4]
adrs: []
evidence: []
ccr: CCR-EL-169
---

# T-P2-45 — The axiom audit replays the kernel

> **Filed by:** T-P2-10 review (omp-reviewer), 2026-09-30.

## Goal

`node scripts/check-lean-axioms.mjs <Lib>` fails when any declaration of the library (or anything it depends on outside the Lean toolchain) is rejected by the kernel on replay, not only when a forbidden token or a disallowed axiom is found.

## Why

The audit (DoD row "no `axiom`, `sorry`, `admit`, `native_decide`") scans tokens and runs `#print axioms`. A declaration added with `set_option debug.skipKernelTC true` (or a raw `addDecl` in a `run_cmd`) is in the built environment without the kernel ever checking it and depends on no axiom, so the audit passes it. The T-P2-10 review showed it on a scratch proof library: `false_claim : False` added that way, then `clampDepth NaN = 42` proved from it — `lake build` ok, `check-lean-axioms` clean. `ts-lean verify` now replays the theorems' dependency closure through the kernel (`Lean.Kernel.Environment.replay` into an environment holding only the toolchain's modules, `packages/cli/src/introspect.ts`) and reports nothing PROVEN on a failed replay; the repository's own merge gate does not.

## Deliverables

- `check-lean-axioms` replays every declaration of the audited library and its closure outside the toolchain (share the replay with `introspect.ts`, one implementation), reporting the rejected declaration with its module.
- A negative test: a scratch library with a `debug.skipKernelTC` declaration fails the audit; the repository libraries still pass.

## Acceptance criteria

- [ ] the scratch `skipKernelTC` library fails `check-lean-axioms`, with the declaration named
- [ ] `check-lean-axioms` on TsLean, TsLean.Examples, TsLeanCorpus, TsLeanCorpus.Oracle, TsLeanProofs passes
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
