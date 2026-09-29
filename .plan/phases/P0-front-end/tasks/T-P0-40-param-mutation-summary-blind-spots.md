---
id: T-P0-40
title: "`EffectSummary.mutatesParams` misses receiver-mutating calls on a parameter and mutation through a callee, so E301/E307/backward never see them"
phase: P0
lane: front
status: in-progress
owner: omp-front-own
claimed_at: 2026-09-29T17:37Z
size: S
priority: critical-path
depends_on: [T-P0-39]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/effects.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/ownership/params.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/effects-trust.test.ts"
  - "packages/front/test/fixtures/effects/**"
  - "fixtures/golden/tsir/*.tsir.json"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-40 — Complete `mutatesParams` (receiver-mutating calls, transitive callee mutation)

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** critical-path
> **Depends on:** T-P0-39 · **Blocks:** T-P3-08 (added to its `depends_on`)

## Goal

`effectSummary` (`packages/front/src/lower/module.ts`) derives `mutatesParams` only from `assign` places rooted at a parameter. Every param-ownership pass (`params.ts` E301/E307, backward functions, `local.ts` pending marks) starts from that list, so a parameter mutated any other way is treated as BORROWED: silently wrong once the passes are wired (JS: the caller's object changed; the value model: it did not).

## Probes (verified 2026-09-29 by T-P0-39, `extractProgram` on a scratch fixture, `effects.mutatesParams` printed)

```ts
type Bag = { items: number[]; n: number }
const inner = (b: Bag): void => { b.n = 1 }
export const pushParam = (b: Bag): void => { b.items.push(1) }   // mutatesParams: []   (expected ["l:b"])
export const viaInner = (b: Bag): void => { inner(b) }           // mutatesParams: []   (expected ["l:b"]: inner mutates its parameter)
```

## Deliverables

- receiver-mutating extCall/libCall (`push unshift splice set add fill pop shift sort reverse delete clear copyWithin`, the `MUTATING_METHODS` of `ownership/local.ts`) whose receiver root is a parameter marks it mutated (share one table, do not fork it);
- a same-program call passing a parameter (as the root of the argument) to a parameter of the callee that the callee mutates marks it mutated, to a fixpoint (mutual recursion terminates);
- tests failing first for both probes, every statement/expression position of the total visitor, a negative control (a callee that only reads its parameter), determinism twice; census of the corpus (goldens are expected byte-identical: `fixtures/golden/tsir` has 0 functions with a non-empty `mutatesParams` today, verify).
