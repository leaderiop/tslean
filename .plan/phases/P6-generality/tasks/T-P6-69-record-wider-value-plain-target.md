---
id: T-P6-69
title: "A value of a wider record type that flows to an interface or alias record type: decide and close the DRT divergence"
phase: P6
lane: front
status: in-progress
owner: wf101-impl-T-P6-69
claimed_at: 2026-12-17T04:01:46Z
size: M
priority: critical-path
depends_on: [T-P6-67]
human_gate: null
touches:
  - "packages/drt/src/run.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/drt/test/record-wider-value-plain*.test.ts"
  - "packages/cli/test/drt-record-wider-value-plain*.test.ts"
  - "packages/cli/test/fixtures/record-wider-value-plain*/**"
  - "packages/front/test/record-wider-value-plain*.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/behaviors/006-p4-drt.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-014]
evidence: []
ccr: CCR-EL-326
---

# T-P6-69 — A value of a wider record type that flows to an interface or alias record type: decide and close the DRT divergence

> **Status:** `in-progress` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-P6-67](T-P6-67-record-class-wider-value.md)
> **Filed by:** T-P6-67 (wf98-impl-T-P6-67), from its DRT probe of the task's claim that an interface or alias target is unaffected.

## Goal

A value whose type is a record with keys beyond the fields of an interface or alias record type, flowing to a position of that type (a return, an argument, an annotated binding, a field, an element), either is refused, located, or is shown not to diverge, by one decision written down here with its evidence. Today it is extracted, and the DRT reports a confirmed divergence.

## Why

T-P6-67's task file assumed "an interface or alias record target is unaffected as far as the DRT is concerned (it compares a plain record by its declared fields); confirm that rather than assume it". The DRT probe refutes it. With a temporary fixture (`interface IPt { readonly x: number; readonly y: number }`):

```ts
export function wideIface(n: number): IPt { const o = { x: n, y: 2, z: 3 }; return o }
```

`wideIface` is extracted, and the DRT (profile `test`, seed `0x7e0f0667`, 100 cases) reports 100 divergences of kind `shape`: `$.z: undeclared field on the Node value` (`packages/drt/src/compare.ts` `undeclaredFields`: "the model's records are exact (EL-COMP-015 §4), so a JavaScript object with an extra own property is observably different"). This is the same narrowing T-P6-67 refuses at a record class type, at a plain record type. It is a missed or spurious DRT divergence either way (critical-path): either the translation narrows silently, or the DRT's exact-record rule is too strict at a declared-type boundary.

## Read first

- T-P6-67's handoff log (the DRT before/after evidence) and `packages/front/src/lower/expr.ts` `widerRecordClassValue` / `widerRecordFlow` (T-P6-67), which stop at a record class target
- `packages/drt/src/compare.ts` `undeclaredFields`, `recordParts`; EL-COMP-015 §4; spec 007 §6 (R-Exact, realm assumption 6)
- `packages/front/src/ownership/exact.ts` header (structural typing: "a subtype with extra fields flows into the supertype-typed parameter")

## Deliverables

- the decision (refuse at the flow, as T-P6-67 does for a record class, or a DRT comparison rule for a declared plain record type), with its TSL-C3 cost measured on the generality census (a refusal of every wider flow to an interface may refuse idiomatic code)
- tests in `packages/front/test/record-wider-value-plain*.test.ts` (or the DRT package, by §6.3 amendment), and a DRT row (temporary fixture) with the divergence before and none after

## Acceptance criteria

- [ ] `wideIface` and its field, element and argument variants are refused, located, or the DRT reports no divergence on them, by the decision recorded in the handoff
- [ ] a value of exactly the interface's record still flows unchanged (front test)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- `packages/front/src/lower/expr.ts` is a §8.1 shared hub: local edits only, cap 2. T-P6-67's `widerRecordFlow` is the same function: this task depends on it (§8.1 rule 3).
- A refusal here moves TSL-C3 (H-15 keeps it a hard P6 gate): measure the census before choosing.
- A parameter of an interface type may hold a wider object at run time from any caller; the DRT generates exact inputs, so only values the program itself widens diverge.

## Out of scope

- A record class target (T-P6-67).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
