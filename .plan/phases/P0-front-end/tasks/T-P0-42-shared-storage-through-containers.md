---
id: T-P0-42
title: "Mutation through a nested place whose intermediate value is a local that escaped into the container is accepted (`w.inner.n = 5` while `item` is also read)"
phase: P0
lane: front
status: in-progress
owner: omp-front-own
claimed_at: 2026-09-29T18:20Z
size: M
priority: critical-path
depends_on: [T-P0-39]
human_gate: null
touches:
  - "packages/front/src/ownership/local.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "packages/front/test/fixtures/ownership-local/input.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-42 — Escape into a container, then mutation through the container

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** T-P0-39 · **Blocks:** T-P3-08 (added to its `depends_on`)

## Goal

`local.ts` records that `item` escaped when it is stored into `w`, and refuses a mutation THROUGH THE NAME `item` afterwards. A mutation through the container (`w.inner.n = 5`, `arr[0].n = 5`) has the container as its root, which is allocated and not escaped, so it is accepted; JS changes the shared object and a later read of `item` sees it, the value model does not. Spec 007 §3 (R-Escape): a place is mutable only if no escape of the ROOTED VALUE (including the values it contains by reference) precedes the mutation.

## Probe (verified 2026-09-29 by T-P0-39)

```ts
type Item = { n: number }; type Wrap = { inner: Item }
export const viaWrap = (): number => { const item: Item = { n: 0 }; const w: Wrap = { inner: item }; w.inner.n = 5; return item.n }
// JS 5; analyzeLocalMutation: no violation. (`arr.push(item); arr[0].n = 5` is the same shape; `arr[0]!` is refused E215, use a checked read.)
```

## Deliverables

- track `flowsInto` (local -> the container roots it is stored into: let-binding initialisers, array/object literals, stores, retaining call receivers) and refuse (TSL-E300) a deep mutation of depth >= 2 (a step through an element / field, not only a slot of the root) whose root contains an escaped local, conservatively when the container is unknown;
- position tables through the total visitor; negative controls (`w.inner.n = 5` where `inner` is a fresh allocation, depth-1 stores, a container of primitives); census (goldens byte-identical expected).
