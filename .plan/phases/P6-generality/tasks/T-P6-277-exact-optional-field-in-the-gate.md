---
id: T-P6-277
title: "The DRT gate gives a spread source an explicit `undefined` in an optional field, which its type does not allow: a false divergence"
phase: P6
lane: drt
status: claimed
owner: wf188-impl-T-P6-277
claimed_at: 2026-12-26T07:16Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/exact-optional-field.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-277 — an optional field that is there and `undefined`

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf185-impl-T-P6-254, from a fixture of T-P6-254. A gate that reports a divergence where the translation is right.

## Goal
The DRT gate samples only values the declared types allow.

## Why
```ts
//@ exact a
//@ exact b
export function mergedOf(a: { readonly rec: number }, b: { readonly rec?: number; readonly mk: number }): { readonly rec: number; readonly mk: number } {
  return { ...a, ...b }
}
```

Under `exactOptionalPropertyTypes` the gate calls it with `[{ rec: 0 }, { rec: undefined, mk: 0 }]` and reports a confirmed divergence: Node gives `{ rec: undefined, mk: 0 }` ("unencodable result: $.rec: expected a number, got a undefined"), Lean `{ rec: 0, mk: 0 }`. Measured (`runDrt`, seed 0x254, 17 cases of 40). The input is ill-typed: `rec?: number` admits no `undefined` under that flag, and a field declared `rec?: number | undefined` is refused as a spread source (`TSL-E216`, EL-COMP-005). The function runs through its helper in the fixture of T-P6-254, so the gate does not see it there.

## Read first
- `packages/drt/src/arbitrary.ts`: how an optional field of a record is drawn
- `spec/components/005-tsir-v0.md`, the node `spreadMerge`; `spec/components/009-drt-encoding.md`, the equivalence of an absent field and one that is `undefined`

## Instructions
1. Red first: the function above, and the same through a nested record, a union's variant and an array.
2. Find out what the TSIR says of a field that admits `undefined` when present, and draw a present `undefined` only there. Where the flag is off, `rec?: number` does admit it: say what the gate does then.

## Acceptance criteria
- [ ] `npx vitest run packages/drt/test/exact-optional-field.test.ts` → exit 0, red before the fix
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The emission of a spread of several sources.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
