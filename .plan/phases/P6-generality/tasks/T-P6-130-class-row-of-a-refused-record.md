---
id: T-P6-130
title: "The row of a class stays `extracted` when the type mapper refused its record"
phase: P6
lane: front
status: in-progress
owner: wf145-impl-T-P6-130
claimed_at: 2026-12-24T18:56Z
size: S
priority: normal
depends_on: [T-P6-106]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/refused-class-record-row.test.ts"
  - "packages/front/test/merged-class-records.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-130 — the row of a class whose record was refused

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf141-impl-T-P6-106`, which met it while bounding its rule to merged classes.

## Goal
The outcome row of a class whose record the type mapper refused is `refused`, with a code that a located diagnostic of the class carries. Its members keep their own outcomes and codes.

## Why
Measured on `main` `93c18deab`; the class is not merged with anything:

```ts
export class C { readonly v: unknown
  constructor(v: unknown) { this.v = v }
  static s(x: number): number { return x } }
```

`t:src/a.ts#C` is `extracted`, while the program holds the diagnostic `TSL-E101 class C is refused, field v` and no declaration of the record. `C.constructor` is refused `TSL-E101` with its own cause. `lowerClass` asks the type of each field, which maps, and the type mapper refuses the same type as a field of a class record.

No wrong program is accepted: only the report and the count of extracted declarations are wrong. A class without a name (`export default class { … }`) has a row `extracted` and no record either.

## Read first
- `lowerClass`, `refusedMergedRecord` and `olderCauseOrNonFinite` in `packages/front/src/lower/module.ts`; `Slot` in `packages/front/test/unknown-passthrough-params.test.ts`; `RefusedClass` in `packages/front/test/numeric-literal-range.test.ts`

## Instructions
1. Refuse the class row when its record was refused. Do not refuse the members with it: T-P6-106 tried that for every class, and `Slot.constructor` lost its own `TSL-E101` and a class that spells `1e999` its `TSL-E218`.
2. Decide the class without a name, and record the decision.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/refused-class-record-row.test.ts` → exit 0, red before the fix
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- A class merged with an interface (T-P6-106, T-P6-120).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
