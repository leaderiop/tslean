---
id: T-P3-14
title: "Guard the R-Exact widening check against drift from the translator's record conversions (`coerceValue` call sites)"
phase: P3
lane: front
status: in-progress
owner: claude-impl-p314
claimed_at: 2026-09-30T18:00Z
size: S
priority: normal
depends_on: [T-P3-11]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/translate/test/widening-flows.test.ts"
  - "packages/front/test/fixtures/ownership-exact/input.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-173
---

# T-P3-14 — Keep the widening check and the translator's conversions in step

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-11](T-P3-11-exactness-enforcement.md)

## Goal

T-P3-11 closed a soundness hole in EL-COMP-007 §6: where a value of one record declaration flows into another, the translator (`packages/translate/src/expr.ts#coerceValue`) rebuilds the record field by field and gives a target field the source's declaration lacks its absent value (`note := none`), while JavaScript reads an excess own key of the value under that name (`const n: Noted = r` with `r: Rule` reads `r.note`). The front-end now refuses such a widening of a non-exact value (`exact.ts#missingOnWidening`, `wideningFlows`) at the flow points the translator converts TODAY: a `let` initializer, a `return` (function and lambda), a lambda's expression body, a required object-literal field, a same-program call argument, a conditional's arms (the `coerceTo` call sites of `expr.ts` and `stmt.ts`). Nothing ties the two lists: a new `coerceTo` site in the translator (a new flow, e.g. `assign`) would reopen the hole silently.

## Deliverables

A test that fails when the translator converts a record at a flow the front-end check does not visit: e.g. a translator test that runs `translateProgram` over a probe program containing one widening per TSIR flow position (built from `tsir-positions.ts`) with the front-end's check bypassed, collects every emitted field-by-field rebuild, and asserts each one is at a position `wideningFlows` reports; or a shared flow table both packages import. Record the choice in EL-COMP-007 §6 if it changes normative text.

## Acceptance criteria

- [ ] adding a `coerceTo` call on a new flow position in the translator makes the new test fail (shown by a scratch mutation, recorded in the handoff)
- [ ] `pnpm check` exits 0; PROTOCOL §7 satisfied

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T14:00Z · omp-own-311 · (new) → todo
- Filed by T-P3-11 (the widening refusal mirrors the translator's conversion sites by hand).

### 2026-09-30T16:00Z · omp-reviewer · note (T-P3-11 review)
- Two record flows the translator does NOT convert today, found by the T-P3-11 review: a whole-local `assign` (`let n: Noted = n0; n = r` with `r: Rule`, emitted `n := r`) and a `props` field of a `spreadMerge` (`{ ...(c ? { k: 1 } : { k: 2 }), m: r }` with `m: Noted`, emitted `m := r`). Both are extracted by the front-end and emit ill-typed Lean (a loud `lake build` failure, not a silent wrong value). If either becomes a `coerceTo` site, the widening check must visit it: include both positions in the guard's probe program.
