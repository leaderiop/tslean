---
id: T-P6-408
title: "A case that does not end waits 5 s and then 30 s, at every case: five DRT mutants hold a complete run for hours, and a user whose function does not end waits as long"
phase: P6
lane: drt
status: claimed
owner: obj-O7
claimed_at: 2026-12-27T15:01Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/drt/src/run.ts"
  - "packages/drt/src/probe.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/given-time.ts"
  - "packages/drt/src/node-runtime.d.ts"
  - "packages/drt/test/given-time.test.ts"
  - "packages/drt/test/endless-cases.test.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "spec/behaviors/006-p4-drt.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-408 — Cases that do not end

> **Filed 2026-12-27T15:01Z under PROTOCOL §16** by obj-O7, on the coordinator's order, from a complete DRT mutation run of 2026-12-27.

## Goal
Every case that ends keeps its verdict. Those that do not end cost seconds together, and the report says what was cut short.

## Why
A case with no answer waits the limit (5 s) and is tried again on fresh processes with `RETRY_FACTOR` times as much (30 s). The two mutants of `roleNames` (`apps/iterative-role-names.ts`) have 200 such cases each, the two of `flattenPermissions` 349, one of `volume-quote.ts#bulkTotal` 67: by calculation 7,000, 12,215 and 2,345 s, and four workers are held for hours.

## Read first
- `packages/drt/src/run.ts` (`OracleProcess`, `runFunction`), `packages/drt/src/tsrunner.ts` (the header: "A deadline is a question", T-P6-281).
- `packages/cli/test/drt-gate.test.ts`: the rows on a request that hangs once and one that never answers.

## Instructions
1. The limit of the oracle counts the time its process was given, as that of the Node worker does.
2. The least time for cases that do not end, with every ending case compared. What is cut short is counted in the report.
3. The Node side by the same rule.
4. The change of what a verdict means goes to the coordinator before the handoff.

## Acceptance criteria
- [ ] Tests, red before: an endless declaration costs a bounded number of full limits; its ending cases are compared; a case that is only slow keeps its verdict; the report counts what was cut short
- [ ] The five mutants measured before and after, the whole run by calculation
- [ ] `.reports/tsl/drt/pr.json` as step 80 writes it is byte-identical
- [ ] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The keys of the DRT mutation results (T-P6-402); the start of a worker (T-P6-405).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
