---
id: T-P0-43
title: "R-UniqueParam accepts a last-use argument that was aliased or stored BEFORE the call (`const y = x; touch(x); return y.n`)"
phase: P0
lane: front
status: in-progress
owner: omp-front-own
claimed_at: 2026-09-29T18:30Z
size: M
priority: critical-path
depends_on: [T-P0-39]
human_gate: null
touches:
  - "packages/front/src/ownership/params.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/fixtures/ownership-local/input.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-43 — Uniqueness of a last-use argument needs a no-earlier-alias check

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** T-P0-39 · **Blocks:** T-P3-08 (added to its `depends_on`)

## Goal

`analyzeParamOwnership` decides that an argument is uniquely owned when the call is the LAST reference to the argument local in the caller. Spec 007 §4 requires that "no other reference is reachable afterwards": a reference created BEFORE the call (an alias binding, a store into a container, a capture) stays reachable and observes the callee's mutation, while the backward function rebinds only the argument name.

## Probes (verified 2026-09-29 by T-P0-39; `touch` mutates its parameter, called only below)

```ts
type Item = { n: number }
const touch = (b: Item): void => { b.n = 1 }
export const aliasBefore = (): number => { const x: Item = { n: 0 }; const y = x; touch(x); return y.n }        // JS 1
export const storedBefore = (): Item[] => { const x: Item = { n: 0 }; const bag: Item[] = []; bag.push(x); touch(x); return bag }
export const wrappedBefore = (): { inner: Item } => { const x: Item = { n: 0 }; const w = { inner: x }; touch(x); return w }
// analyzeParamOwnership: backwardFns has `touch`, no TSL-E301, in all three
```

## Deliverables

- the argument local must not have escaped by any site other than this call (reuse `ownership/local.ts` escape facts, exported per local WITH its escape sites so the call's own argument position is excluded; a callee that returns its argument is an alias of it);
- TSL-E301 for the three probes; controls: `fresh` (no alias), a read-only earlier use (`x.n` read), the accepted v0 residual (`x.f = 1` AFTER `f(x)` is a dead store) stays accepted;
- position tables through the total visitor; census (goldens byte-identical expected).
