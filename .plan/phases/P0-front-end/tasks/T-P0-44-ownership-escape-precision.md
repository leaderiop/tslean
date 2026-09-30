---
id: T-P0-44
title: "Flow-insensitive escape refuses the mutate-then-publish builder (`it.n = 1; out.push(it)`) and in-place element updates (`for (const it of xs) it.n++`)"
phase: P0
lane: front
status: in-progress
owner: claude-impl-p044
claimed_at: 2026-09-30T00:00Z
size: M
priority: normal
depends_on: [T-P0-39]
human_gate: null
touches:
  - "packages/front/src/ownership/local.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "packages/front/test/fixtures/ownership-local/input.ts"
  - "packages/front/test/ownership-integration.test.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-44 — Order-sensitive escape (loud over-refusal, precision only)

> **Status:** `in-progress` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** T-P0-39

## Goal

Spec 007 R-Escape refuses a mutation AFTER an escape. `local.ts` is flow-insensitive (v0): any escape anywhere refuses every mutation of the root, and since T-P0-39 a retaining call such as `push` counts as an escape whatever it returns. Nothing wrong is accepted; correct programs are refused with TSL-E300 (loud), which will show up when T-P3-08 wires the pass. Corpus census at T-P0-39: 0 violations over `fixtures/golden/tsir` (no such shape in the 47 apps).

## Probes (verified 2026-09-29)

```ts
export const buildThenPush = (): Item[] => { const it: Item = { n: 0 }; it.n = 1; const out: Item[] = []; out.push(it); return out }   // TSL-E300, legal per spec
export const bumpAll = (xs: Item[]): void => { for (const it of xs) { it.n = it.n + 1 } }   // TSL-E300 (name bound to a value allocated elsewhere)
```

## Deliverables

- an escape has a position: mutation is refused when some escape can PRECEDE it (source order, plus loop back-edges as in T-P0-39's E307 rule, allocation inside the loop body resets); keep every current refusal test;
- decide `bumpAll` with T-P3-05 (element mutation of a parameter array is a mutation of the parameter's interior: it should be `pending`, not E300) and record it.
