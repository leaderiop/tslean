---
id: T-P0-41
title: "E307 ignores opaque externals (and throwing library models) as throw sites: `b.n = 1; s.indexOf(x)` is accepted although the function summary says it throws"
phase: P0
lane: front
status: in-progress
owner: omp-front-own
claimed_at: 2026-09-29T18:07Z
size: S
priority: critical-path
depends_on: [T-P0-39]
human_gate: null
touches:
  - "packages/front/src/ownership/params.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/effects.ts"
  - "packages/front/test/fixtures/ownership-params/**"
  - ".plan/phases/P0-front-end/tasks/T-P0-50-throw-summary-function-values.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-41 — Throw sites of the R-ThrowPath rule: externals and library models

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** critical-path
> **Depends on:** T-P0-39 · **Blocks:** T-P3-08 (added to its `depends_on`)

## Goal

`throwAfterMutation` (`ownership/params.ts`) counts a `throw` statement and a `call` to a same-program throwing function. `refineThrowEffects` (`effects.ts`) also marks every function that calls an opaque `extCall` as `effects.throws: true` (externals are conservative throwers), but the E307 rule does not treat an `extCall` (or a registry `libCall` whose entry records `throws`, T-P0-18) after the first parameter mutation as a throw site. JS keeps the partial mutation when the external throws.

## Probe (verified 2026-09-29 by T-P0-39)

```ts
type Bag = { n: number }
export const extAfterMut = (b: Bag, s: string): number => { b.n = 1; return s.indexOf("x") }
// mutatesParams ["l:b"], effects.throws true, analyzeParamOwnership(owns b): no TSL-E307, backwardFns has it
```

## Deliverables

- decide (recommendation: an `x:es/` non-retaining pure read member of `String/Number/Math/JSON/Array/Map/Set` does not throw unless the registry entry says so; every other external is a throw site, exactly as `refineThrowEffects` assumes) and record the decision in the handoff log; reuse the retention table of `ownership/local.ts` (`externalRetainsArgs`) rather than a second list;
- E307 for an external/library throw site after the first mutation and, through T-P0-39's loop rule, anywhere in a loop that also mutates (position tables, both orders);
- negative controls: the same external BEFORE the first mutation, a pure ES read after it, a registry model without `throws`;
- `effects.ts` has `externThrows.set(id, external.throws !== null ? true : true)` (a tautology): fix or document it in the same change if the decision touches it.
