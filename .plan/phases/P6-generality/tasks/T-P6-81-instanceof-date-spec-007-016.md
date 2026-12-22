---
id: T-P6-81
title: "Spec 007 §10 and spec 016 state the `instanceof Date` test: its located realm.7 reliance and its coverage row"
phase: P6
lane: process
status: in-progress
owner: wf132-impl-T-P6-81
claimed_at: 2026-12-22T23:24:30Z
size: S
priority: normal
depends_on: [T-P6-57, T-P6-60]
human_gate: null
touches:
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-362                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-81 — the `instanceof Date` test in spec 007 §10 and spec 016

> **Found by:** T-P6-57 (2026-12-22), filed by its implementer (wf128-impl-T-P6-57) under PROTOCOL §6 step 5. T-P6-60, of the same wave, lists both files; T-P6-57 left them out of its claim so that both tasks could run.

## Goal
The two specs that describe realm assumption 7 and the construct coverage say what the code does since T-P6-57.

## Why
T-P6-57 (CCR-EL-360) lowers `x instanceof Date` to the `typeTest` operation `instanceof` and records a located `a:realm.7.<name>.<n>` at each test. EL-COMP-005 §6 states it. EL-COMP-007 §10, *Located reliances*, still says that only a member call on a `Date` that is not fresh relies on the seventh assumption, and calls that list the assumption's whole trusted surface. The `BinaryExpression` row of EL-COMP-016 does not mention `instanceof`.

## Read first
- `spec/components/005-tsir-v0.md` §3 (`typeofUnion`) and §6 (`typeTest`), revision 1.36
- `packages/front/src/ownership/realm.ts` (`dateReliances`), `packages/front/src/lower/expr.ts` (`lowerInstanceofDate`, `mayHoldDate`, `lowerAsCast`)

## Instructions
1. EL-COMP-007 §10: add the `instanceof Date` test to *Located reliances* (numbered with the member calls, in source order), and the union with a `Date` member to the refused flows into `Date` (`TSL-E305`).
2. EL-COMP-016: add `instanceof` to the `BinaryExpression` row (modelled for `Date` over a value typed `Date` or a union of primitive members and `Date`; every other one `TSL-E213`).
3. Change no code.

## Acceptance criteria
- [ ] both specs state the behaviour of `packages/front/test/string-or-date-union.test.ts` — `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- The statement of realm.7.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
