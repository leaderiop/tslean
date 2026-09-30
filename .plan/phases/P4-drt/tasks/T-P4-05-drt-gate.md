---
id: T-P4-05
title: "Comparator, classification, shrinking and the `ts-lean drt` gate"
phase: P4
lane: drt
status: in-progress
owner: claude-impl-p405
claimed_at: 2026-09-30T13:11:12Z
size: L
priority: critical-path
depends_on: [T-P4-02, T-P4-03, T-P4-04, T-P4-10]
human_gate: null
touches:
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/run.ts"
  - "packages/cli/src/commands/drt.ts"
  - "scripts/check-steps/80-drt-pr.mjs"
  - ".reports/tsl/drt/**"
  - "packages/drt/test/compare.test.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/index.ts"
  - "packages/drt/src/node-runtime.d.ts"
  - "packages/cli/test/drt.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: [TSL-S3, TSL-P4]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-174
---

# T-P4-05 — Comparator, classification, shrinking and the `ts-lean drt` gate

> **Status:** `todo` · **Size:** L · **Lane:** drt · **Priority:** critical-path
> **Depends on:** [T-P4-02](T-P4-02-lean-oracle.md), [T-P4-03](T-P4-03-arbitraries.md), [T-P4-04](T-P4-04-ts-runner.md)
> **Unblocks:** [T-P4-06](T-P4-06-test262-subset.md), [T-P4-07](T-P4-07-drt-mutation.md), [T-PS-07](../../PS-smt/tasks/T-PS-07-claim-levels.md), [T-P5-05](../../P5-adapters/tasks/T-P5-05-async-adapter.md), [T-P5-06](../../P5-adapters/tasks/T-P5-06-json-adapter.md), [T-P5-07](../../P5-adapters/tasks/T-P5-07-schema-inputs.md), [T-P4-08](T-P4-08-nightly-ci.md), [T-P5-03c](../../P5-adapters/tasks/T-P5-03c-effect-drt.md), [T-P6-03a](../../P6-generality/tasks/T-P6-03a-generality-proofs-a.md), [T-P6-03b](../../P6-generality/tasks/T-P6-03b-generality-proofs-b.md), [T-P6-03c](../../P6-generality/tasks/T-P6-03c-generality-proofs-c.md)

## Goal

`pnpm ts-lean drt --profile pr|nightly [--seed s]` runs every translated exported function: generate → TS runner → Lean oracle → compare. Lean `fail`/`div` are counted as out-of-model coverage. Divergences are shrunk and written to `.reports/tsl/drt/divergences.json` with seed and minimal input. The PR profile (e.g. 200 cases per function) runs in `pnpm check`; nightly is ≥ 10⁶ cases in total.

## Why

TSL-S3 (0 divergences) is the P4 hard gate, and the evidence level TESTED(K, seed) comes from here (ARCHITECTURE §6).

## Read first

- `spec/components/009-drt-encoding.md`
- fast-check shrinking API

## Deliverables

- `compare.ts` (−0 policy, NaN equality for reporting, undefined vs missing), `run.ts`, the CLI subcommand, the run-check step, a JSON report (per function: cases, ok, throw, out-of-model, divergences)
- `ts-lean drt --bench` (cases/s per core, TSL-P4)

## Instructions

1. Out-of-model ratio per function is reported. > 50 % means the generator mostly hits `fail`, so add preconditions (or use PS-05).

## Acceptance criteria

- [ ] `pnpm ts-lean drt --profile pr` exits 0 on the corpus
- [ ] the nightly profile completes and records ≥ 10⁶ cases with 0 divergences (paste the report summary)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Timeouts on the Lean side (div?) must not be counted as passes or as failures. They're a third bucket.

## Out of scope

- The test262 subset (T-P4-06)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
