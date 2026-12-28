---
id: T-P6-439
title: "The verify report reads one row of fixtures/README.md, and that file changed 185 times in a week: the rows that deviate have a small file of their own"
phase: P6
lane: process
status: claimed
owner: obj-O3-rev-409
claimed_at: 2026-12-27T21:52Z
size: S
priority: normal
depends_on: [T-P6-418]
human_gate: null
touches:
  - "fixtures/DEVIATIONS.md"
  - "fixtures/README.md"
  - "fixtures/apps/permission-provenance.ts"
  - "proof/Proof/PermissionProvenance.lean"
  - "packages/cli/src/pipeline/layout.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - "scripts/check-plan.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "tests/check-plan.test.ts"
  - "tests/gate.test.ts"
  - "spec/README.md"
  - "spec/components/013-tsl-report.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-470
---

# T-P6-439 — The deviations have a file of their own

> **Filed 2026-12-27T21:52Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A new row in `fixtures/README.md` runs no test of the verify report again.

## Why
`fixtures/README.md` changed in 185 commits since 2026-12-20. The report reads it for the rows that say **Deviates from**: there is one. The test files that read it for that take about 170 s.

## Read first
- `fixtureDeviations` in `packages/cli/src/commands/verify.ts`, `packages/cli/src/pipeline/layout.ts`, EL-COMP-013 §4.

## Instructions
1. `fixtures/DEVIATIONS.md` holds the rows that deviate, and the report reads only that. One source: the README links to the file and repeats no row.
2. `check-plan.mjs` refuses a "Deviates from" row that stands anywhere else under `fixtures/`, and a missing file. Without it the entry would leave the register unseen.
3. The report changes in the file it names, and in nothing else.

## Acceptance criteria
- [ ] The report before and after, compared
- [ ] Rows for the two refusals; hand mutants
- [ ] Which test files still read `fixtures/README.md`
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
