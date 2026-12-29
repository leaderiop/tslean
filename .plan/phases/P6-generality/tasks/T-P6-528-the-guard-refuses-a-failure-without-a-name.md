---
id: T-P6-528
title: "The guard refuses a test row that takes any failure of the model; the last three files name theirs"
phase: P6
lane: translate
status: claimed
owner: obj-O9
claimed_at: 2026-12-29T12:37Z
size: S
priority: normal
depends_on: [T-P6-518, T-P6-503, T-P6-498, T-P6-350, T-P6-351, T-P6-353]
human_gate: null
touches:
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/element-of-narrowed-unknown.test.ts"
  - "packages/translate/test/recursive-function-given-to-another.test.ts"
  - "packages/translate/test/value-printer-guard.test.ts"
  - "packages/translate/test/value-printer.test.ts"
  - "packages/translate/test/support/value-printer.ts"
  - "packages/translate/test/support/union-answers.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-528 — No row takes any failure of the model

> **Filed 2026-12-28T16:45Z under PROTOCOL §16** by obj-O1-rev-401, on the coordinator's order: the second pass of T-P6-518, whose files other tasks held.

## Goal
Every row that expects the model to stop names the failure, and a new row that does not is refused.

## Why
`some (.error (.model _)) => true` and `ENDS.modelFails()` without a name take any failure, so the row stays green when Lean stops for another reason than the one it was written for. T-P6-518 named the reasons in 25 files.

## Read first
- T-P6-518: how the reasons were found (`#eval` prints the end of each row) and how other failures were planted

## Instructions
1. `flow-conversions` (three places, 12 rows, all `unsupported`, as Lean gave them on 2026-12-28), `element-of-narrowed-unknown` (`model failure`) and `recursive-function-given-to-another`: ask Lean how each row ends, compare it with what the row says, name it.
2. The guard refuses `ENDS.modelFails()` and a pattern `.model _` without a name, in `packages/translate/test` and `packages/drt/test`. `value-printer.test.ts` is about the pattern itself and stays.
3. If nothing but the printer's own test then calls `modelFails` without a name, make the name required in its type.

## Acceptance criteria
- [ ] The guard is red for a planted row that takes any failure of the model, and no file is excepted but `value-printer.test.ts`
- [ ] Each changed file → exit 0 in the real Lean, and each converted row is red with another failure in its place
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
