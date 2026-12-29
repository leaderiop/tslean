---
id: T-P6-665
title: "The name of an instance of a generic record does not double with each level, and two instances never share one"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-649]
human_gate: null
touches:
  - "packages/front/src/mono.ts"
  - "packages/front/test/deep-types-cost.test.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: null
---

# T-P6-665 — The names of nested instances

> **Filed 2026-12-29 under PROTOCOL §16** (O7) by obj-O7 on the coordinator's order. Found by a868d9042a7000864 in the review of T-P6-649. To be taken after T-P6-371 and T-P6-658.

## Goal
The extraction of a program with nested generic records takes a time that grows with its types, and each instance still has a name of its own.

## Why
```ts
export interface Pair<A, B> { readonly a: A; readonly b: B }
type T0 = number
type T1 = Pair<T0, T0>
type T2 = Pair<T1, T1> // and so on
export function f(t: T, n: number): number { return n }
```
Measured by the reviewer on 71ddd7b25: 0.15 s at 12 levels, 0.6 s at 16, 2.4 s at 18, twice as much for each level, so at 30 levels it does not end. One function grows in the count of all calls: 696 at 7 levels, 98,162 at 14, in `mono.ts`. By reading, `instanceKey` writes the whole names of the arguments into the name of an instance, so the name is 2^n long. The same chain with a tuple in the place of the record stays at 0.15 s, for a shared tuple has a digest (`shared-types.ts`).

No wrong result, and no real program is known to show it.

## Instructions
1. Measure first: the longest name of an instance, and the time spent in `instanceKey`, over the 739 programs of `compare-outputs` and the eight projects. If a real program suffers, tell the coordinator: the task becomes critical-path.
2. Inside, one number or digest for each instance, shared between equal arguments. Outside, a readable name of limited length.
3. Two instances never get the same name: a clash is refused, not resolved in silence. A row makes one.
4. A name that is short today stays as it is, so that no golden moves without need.
5. Look at every other place that writes a type out in full: the output on the screen, the messages, the TSIR, the Lean text, the source maps. Else the doubling only moves there.

## Acceptance criteria
- [ ] The measurement of step 1 is in the handoff log
- [ ] `deep-types-cost.test.ts` has a chain of generic records, for an interface, a class and a union, and no function goes along each path; 30 levels end
- [ ] A clash of two names is refused, with a row
- [ ] None of the 739 programs changes, or each change is named with its reason
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
