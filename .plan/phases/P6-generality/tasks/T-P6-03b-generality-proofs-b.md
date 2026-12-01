---
id: T-P6-03b
title: "Demo properties on generality library B"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P6-02, T-P4-05, T-PS-07, T-P5-05, T-P5-06, T-P6-04]
human_gate: null
touches:
  - "proof/TsLeanProofs/Generality/B/**"
  - ".plan/reports/P6-generality-b.md"
kpis: [TSL-C3, TSL-E1]
adrs: []
evidence: []
---

# T-P6-03b — Demo properties on generality library B

> **Status:** `todo` · **Size:** L · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md), [T-P4-05](../../P4-drt/tasks/T-P4-05-drt-gate.md), [T-PS-07](../../PS-smt/tasks/T-PS-07-claim-levels.md), [T-P5-05](../../P5-adapters/tasks/T-P5-05-async-adapter.md), [T-P5-06](../../P5-adapters/tasks/T-P5-06-json-adapter.md), [T-P6-04](T-P6-04-any-typed-boundaries.md) (library B = luxon@4262a38 is unchecked JavaScript: see the 2026-12-01 handoff entry before scheduling)
> **Unblocks:** [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

For generality library B (the second in H-4's list), at least 3 meaningful properties are PROVEN, with DRT TESTED evidence and SMT BOUNDED checks where applicable.

## Why

The generality claim needs proofs, not only extraction rates (KPI-GATES P6 row 3).

## Read first

- the library docs/tests
- `lean/TsLean/Spec.lean`

## Deliverables

- the proofs + a report file

## Instructions

1. Pick properties with the library's own tests as oracles. Record which test inspired each property.

## Acceptance criteria

- [ ] ≥ 3 PROVEN properties for this library in `report.json`
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Avoid trivial properties (a reviewer checks meaningfulness).

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T02:10Z · wf17-plan-P6 · todo → todo (plan note: measured before scheduling; `depends_on` += T-P6-04)
- Measurement: `pnpm -s ts-lean verify --project fixtures/generality/luxon@4262a38/tsconfig.ts-lean.json --report .tmp/p6b/report.json --gate` → exit 0, "343 declarations: 65 extracted, 278 refused by the front end; 63 translated, 2 refused; 0 theorems". `ts-lean extract --json`: 292 outcomes, 13 extracted (all constants: `INVALID`, `MAX_DATE`, `VERSION`, `NBSP`, …, and `daysInYearAccurate`/`daysInMonthAccurate`), 278 refused; codes per declaration: TSL-E100 160, E244 49, E121 24, E231 14, E208 13, E213 9, E305 2, E230 2, E205 2, E313/E104/E242 1 each.
- Finding: luxon is untyped JavaScript. Every helper a meaningful property would be about (`src/impl/conversions.js`: `gregorianToWeek`/`weekToGregorian`, `gregorianToOrdinal`/`ordinalToGregorian`, `dayOfWeek`, 14 of 14 functions; `src/impl/util.js`: `isLeapYear`, `daysInMonth`, `floorMod`, `weeksInWeekYear`, …, every function) has unannotated parameters and is refused `TSL-E100` (implicit `any`). T-P6-04 makes that origin explicit and keeps it refused (its Pitfall: treating implicit `any` as `unknown` is a soundness change; type inference is out of scope), and refuses `allowJs` without `checkJs`. With `checkJs: true` in a scratch copy, `ts-lean extract` refuses the whole project: 713 type errors (365 TS7006 implicit any, 68 TS2339, 67 TS2322, 54 TS7053). The typed surface (JSDoc on the `DateTime`/`Duration`/`Interval` class methods) sits behind T-P6-05/06/09, `Intl` (TSL-E213, host-locale dependent, no task) and mutable module state (`Settings`, TSL-E231).
- Consequence: no set of construct tasks makes library B reach 3 meaningful PROVEN properties under ADR-EL-006 and T-P6-04. This needs a human decision (H-4 owns the corpus; ADR-EL-006 owns the implicit-`any` rule), not more tasks; reported to the orchestrator. `depends_on` gains T-P6-04 only, because it is the task whose outcome forces the decision.
