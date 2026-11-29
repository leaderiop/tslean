---
id: T-RUN-14
title: "A lake bound above setTimeout's maximum is refused or clamped, not turned into a 1 ms kill"
phase: RUN
lane: smt
status: in-progress
owner: wf3-impl-T-RUN-14
claimed_at: 2026-11-29T14:31:53Z
size: S
priority: normal
depends_on: [T-RUN-13]
human_gate: null
touches:
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/test/oracle-build.test.ts"
  - "docs/cli.md"
kpis: []
adrs: [ADR-EL-015]
evidence: []
ccr: null
decision: [D-07]
findings: [C06.14]
fulfils: []
relates: [T-RUN-09, T-RUN-13]
---

# T-RUN-14 — A lake bound above setTimeout's maximum is refused or clamped

> **Filed 2026-11-29 under PROTOCOL §6.5** from the T-RUN-13 implementation (wf2-impl-T-RUN-13).

## Goal
`--oracle-build-timeout`, `TSL_ORACLE_BUILD_TIMEOUT` (analyze, drt) and `--lake-timeout`, `TSL_LAKE_TIMEOUT` (verify) never produce a bound that kills `lake` at once. A value above what the asynchronous adapter can wait for (2^31 - 1 ms, about 24.8 days) is either a usage error (exit 2) or clamped to that maximum. The choice is recorded in the handoff and in `docs/cli.md`.

## Why
`parseOracleBuildTimeout` accepts any positive finite number. `boundedToolchain` (`pipeline/drt-corpus.ts`) turns it into `timeoutMs`, and the asynchronous adapter (`lean/toolchain.ts`, `runAsync`) passes it to `setTimeout`. Node sets a delay above 2147483647 ms to 1 ms (with a `TimeoutOverflowWarning`). So `--oracle-build-timeout 3000000` (about 35 days) kills every `lake` call after 1 ms, and the run reports `oracle build timed out after 3000000s`. Found during T-RUN-13's mutation proof: a mutant that replaced the bound with `1e9` seconds killed the fake lake at once instead of letting it hang.

## Findings addressed
- C06.14: fully.

## Decision
- D-07: the bound lives in the adapter (`lean/toolchain.ts`) and the parse in `pipeline/drt-corpus.ts`; the commands only thread them through.

## Read first
`packages/cli/src/lean/toolchain.ts` (`runAsync`, the `setTimeout` of `options.timeoutMs`), `packages/cli/src/pipeline/drt-corpus.ts` (`parseOracleBuildTimeout`, `boundedToolchain`), `commands/verify.ts` (`lakeTimeoutSeconds`, T-RUN-13).

## Deliverables
- The parse refuses (or the adapter clamps) a bound above 2^31 - 1 ms. The synchronous adapter behaves the same way.
- A test: `--oracle-build-timeout 3000000` with a fake `lake` that answers after 2 s is not `timed out` (or is a usage error, per the choice).

## Acceptance criteria
- [ ] `pnpm vitest run packages/cli/test/oracle-build.test.ts` exit 0
- [ ] the new test fails with the current code (mutation: restore the unbounded parse)
- [ ] `node scripts/check-plan.mjs` exit 0

## Out of scope
- Any other change to the bound's default or names.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
