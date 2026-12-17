---
id: T-P6-70
title: "Admit a wider record value at a record class argument whose narrowing the callee cannot let out (post-lowering, by the callee's effects)"
phase: P6
lane: front
status: claimed
owner: wf102-impl-T-P6-70
claimed_at: 2026-12-17T07:12:58Z
size: M
priority: normal
depends_on: [T-P6-67]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/integrate.ts"
  - "packages/front/test/record-class-argument-unobservable*.test.ts"
  - "packages/front/test/class-heritage.test.ts"
  - "packages/front/test/record-class-wider-value.test.ts"
  - "packages/translate/test/class-heritage.test.ts"
  - "packages/cli/test/drt-class-heritage.test.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-014]
evidence: []
ccr: null
---

# T-P6-70 — Admit a wider record value at a record class argument whose narrowing the callee cannot let out (post-lowering, by the callee's effects)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-67](T-P6-67-record-class-wider-value.md)
> **Filed by:** T-P6-67 (wf98-impl-T-P6-67), from the T-P6-06 conflict its refusal at an argument position met.

## Goal

A value of a wider record type passed as an argument to a program function at a record class parameter is admitted again when the narrowed record provably never leaves the callee: its result type and its other parameters hold no record, it throws nothing (transitively), and it passes the parameter to no other function. T-P6-06's `viaBase` (`baseX(p)` with `p: Point3`, `baseX(p: Point)`) is extracted again and runs in the DRT with 0 divergences, as before T-P6-67.

## Why

T-P6-67 refuses a value of a wider record type at every position of a record class type (TSL-E214), arguments included, because the conversion to the class's record drops own properties Node keeps, and the narrowed value can come back out: as the callee's result (`function id(p: Pt): Pt { return p }`) or through the throw channel (`throw p` of a record is admitted: `function throwIt(p: Pt): number { throw p }`, extracted on main 2026-12-16). A judgement at lowering time cannot see the callee's throws or its calls, so T-P6-67 stays strict and refuses `viaBase`, which T-P6-06 admitted and whose DRT run had 0 divergences (`packages/cli/test/drt-class-heritage.test.ts`). The callee only reads the fields, which agree on both sides, and treats its parameter as possibly wider already (R-Exact, `ownership/exact.ts`: a parameter is not exact). So the refusal is sound but loses a T-P6-06 feature (a subclass value passed where its base is expected) and any read-only use of a wider value.

## Read first

- T-P6-67's handoff log (the probes of the leak channels: module `let` TSL-E231, a parameter mutation TSL-E313, `throw p` admitted) and `widerRecordClassValue` in `packages/front/src/lower/expr.ts`
- `packages/front/src/ownership/exact.ts` (`programFlows`, the post-lowering flow sites, effects); T-P6-06 and its tests

## Deliverables

- a post-lowering judgement of the argument flows T-P6-67 refuses, with the callee's TSIR (result, `throws`, `effects`, calls of the parameter), admitting those the callee cannot let out
- `viaBase` extracted again and back in the RUN list of `packages/cli/test/drt-class-heritage.test.ts` with 0 divergences; tests in `packages/front/test/record-class-argument-unobservable*.test.ts` (a read-only callee admitted; a callee that returns, throws or passes on the parameter refused)

## Acceptance criteria

- [ ] `viaBase` is extracted and the DRT reports 0 divergences on it (cli test)
- [ ] an argument into a callee that returns, throws or passes on the value stays refused TSL-E214 (front test)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- `packages/front/src/lower/expr.ts` is a §8.1 shared hub: local edits only, cap 2.
- A refusal recorded at lowering cannot be withdrawn later: the argument case has to move to the post-lowering pass, not be added beside it.

## Out of scope

- Any position other than an argument (T-P6-67 refuses them; their narrowed value is the caller's own).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
