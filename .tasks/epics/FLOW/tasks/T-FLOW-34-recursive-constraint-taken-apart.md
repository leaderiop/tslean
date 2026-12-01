---
id: T-FLOW-34
title: "A recursive constraint whose base constraint mentions the type parameter (`T extends Sized<T>`) is taken apart by the opaque-site relation"
phase: FLOW
lane: front
status: in-progress
owner: wf17-impl-T-FLOW-34
claimed_at: 2026-12-01T01:33:31Z
size: M
priority: critical-path
depends_on: [T-FLOW-29, T-FLOW-33]
human_gate: null
touches:
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/fixtures/call-flows/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02, D-09]
findings: [C01.28]
fulfils: []
relates: [T-FLOW-22, T-FLOW-29]
---

# T-FLOW-34 — take a recursive constraint apart

> **Filed 2026-11-30 under PROTOCOL §6 step 5** (`[wf10-impl-T-FLOW-29]`) from the T-FLOW-29 review (finding F4, survivor R3). Pre-existing at the top (T-FLOW-22). **Checked first:** `rg -n "recursive constraint|Sized<T>|Box<T>>" .tasks/epics .plan/phases` finds only the T-FLOW-22/29 rows that pin records.

## Goal
`takesChainTop<T extends Sized<T>>(x: T)` (`interface Sized<T> { readonly length: number; readonly next?: T }`) called with `ReadonlyArray<number>`, and the nested `takesNestedChain<T extends Sized<T>>(xs: ReadonlyArray<T>)` called with `ReadonlyArray<ReadonlyArray<number>>`, are refused TSL-E305 at the argument: the callee knows the value only as a `Sized`, a record, and a spread loses `length`.

## Why
The base constraint `Sized<T>` mentions `T`: the type mapper refuses a type that mentions an unbound type parameter, so no rule takes `Sized<T>` apart and the relation finds no flow; the instantiated reading then accepts (rows `chainTopArray`, `nestedChain` pinned accepted on the T-FLOW-29 branch, "a pinned gap or its control, filed"). Relating the constraint WITH the substitution below it (T-FLOW-29 survivor R3) takes it apart no further: the declared object type is still not mapped. Node: `({ ...[1, 2] }).length === undefined`.

## Findings addressed
- C01.28: closed.

## Decision
- D-02, D-09.

## Read first
- `relate` (the substitute branch), `fieldRule`, `mappedRule` and `parameterThrough` / `substitutedThrough` in `call-flows.ts`; the T-FLOW-22 `boxedRecord` / `linkedRecord` rows (records stay accepted).

## Deliverables
- `call-flows.ts`: a constraint that mentions its own type parameter is related so that a non-record value where it declares a record is a flow (for example: a declared object type with properties is a record shape whatever its type arguments, so a non-record argument there is a flow; its properties are related with the substitution applied below).
- Rows: `chainTopArray`, `nestedChain` flipped to refusals; `boxedRecord`, `linkedRecord` and a `Sized` record control stay accepted.

## Acceptance criteria
- [ ] `chainTopArray` and `nestedChain` are refused TSL-E305 at the argument, with a Node witness
- [ ] The T-FLOW-22 recursive-constraint record rows stay accepted; every other T-FLOW-11/22/29 row unchanged
- [ ] `node scripts/check-plan.mjs` exits 0; the full `pnpm check` exits 0 with the known baseline failures only

## Out of scope
- Constraints that are mapped or conditional types (residual by design).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
