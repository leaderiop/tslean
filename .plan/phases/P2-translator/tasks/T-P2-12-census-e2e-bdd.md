---
id: T-P2-12
title: "End-to-end census and BDD scenarios for translate/verify"
phase: P2
lane: translate
status: in-progress
owner: claude-impl-p212
claimed_at: 2026-09-30T14:00:00Z
size: M
priority: normal
depends_on: [T-P2-10, T-P0-13]
human_gate: null
touches:
  - "scripts/tsl-census.mjs"
  - ".reports/tsl/census/**"
  - "features/ts_lean_verify.feature"
  - "features/ts_lean_verify.steps.test.ts"
  - "spec/traceability.md"
  - "spec/README.md"
  - "features/step-definitions/VerifySteps.ts"
  - "features/README.md"
  - "scripts/tsl-census-e2e.mjs"
  - "tests/tsl-census-e2e.test.ts"
  - "packages/cli/src/main.ts"
  - "packages/cli/src/node-cli.d.ts"
  - "packages/cli/test/main.test.ts"
kpis: [TSL-C1, TSL-M1]
adrs: []
evidence: []
ccr: CCR-EL-172
---

# T-P2-12 — End-to-end census and BDD scenarios for translate/verify

> **Status:** `in-progress` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-10](T-P2-10-cli-verify-report.md), [T-P0-13](../../P0-front-end/tasks/T-P0-13-census-v2.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md), [T-P6-02](../../P6-generality/tasks/T-P6-02-generality-census.md), [T-P2-17](T-P2-17-p217-normative.md)

## Goal

`tsl-census.mjs --translate` reports, per qadi declaration: extracted → translated → Lean-typechecked (per-module `lake env lean` with failures attributed to declarations via source maps). BDD scenarios cover `verify` (a proved property; a broken proof reported at a TS line; an ill-typed file refused).

## Why

TSL-C1 end to end (not just front-end) and TSL-M1 (gain per capability commit) are the headline product numbers. The scenarios anchor the user-visible contract.

## Read first

- `scripts/tsl-census.mjs` (T-P0-13)
- `features/` conventions

## Deliverables

- the census flag + a report
- the feature + steps + REQ ids + a CCR row

## Instructions

1. Per-declaration Lean checking: translate the module, then compile it. A failing module marks the declarations whose Lean decls appear in the error ranges (via the source map) as `lean-failed`.

## Acceptance criteria

- [ ] with qadi present: the e2e census numbers are reported and deterministic
- [ ] `pnpm vitest run features/ts_lean_verify.steps.test.ts` passes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Compiling 42 qadi modules can be slow. Cache by TSIR content hash.

## Out of scope

- Improving coverage

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
