---
id: T-P6-380
title: "A generic tagged union is mapped again on every path to it: the extraction takes a time exponential in the depth of generic unions that mention another twice"
phase: P6
lane: front
status: claimed
owner: obj-O7
claimed_at: 2026-12-26T21:37Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/context.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/generic-union-mapped-once.test.ts"
  - "stryker.config.skip.json"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-380 — a generic union, mapped once per instance

> **Filed 2026-12-26 by wf196-impl-T-P6-348**, found while measuring the other walks of `packages/front/src` for T-P6-348 (not its cause: that one was a yes/no search that forgot what it had read).

## Goal
An instance of a generic tagged union (`Tree<number>`) is mapped once, however many fields mention it.

## Why
A chain of generic unions of 4 variants, each variant with two fields of the next (`type A0<T> = { k: "v0"; n: T; left: A1<T> | undefined; right: A1<T> | undefined } | …`), and `function f(x: A0<number>): A0<number>`: 2 unions 1.0 s, 3 unions 3.1 s, 4 unions 21 s, 5 unions over 100 s (stopped). The same chain without the type parameter takes 1.1 s at 40 unions once T-P6-348 is in. The profile gives `mapDiscriminatedUnion` (`types/map-type.ts`) nearly all of it, most of it spent in calls to the checker. A generic record does not grow so: 24 levels take 0.6 s.

## Read first
- `packages/front/src/types/map-type.ts`: `mapDiscriminatedUnion`, `mapUnion`
- `packages/front/src/types/structural.ts`: `mapObject`, `expanding`, and the `instances` cache a generic record is answered from
- `packages/front/src/types/context.ts`: `checkpointTypeMap` (a failed union registers nothing), `noteReusedSites` (an answer from a cache notes its site)

## Instructions
1. Red first: the chain above, with a bound on the number of times an instance is mapped, not on the time.
2. Answer an instance that was mapped from what it mapped to. Keep the three rules of the mapper: a mapping that failed registers nothing, a declaration's site does not depend on which use was met first, and a recursive instance refers to itself.
3. Measure the neighbours: a generic union that is recursive, one behind an alias, one with two type parameters, one that is refused.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/generic-union-mapped-once.test.ts` → exit 0, the new case red before the fix
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The inference of type arguments (the next task) and tuples (the one after).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T22:20Z · obj-O7 · claimed → blocked
- Blocked by T-P6-293, which holds `packages/front/test/lower-panic.test.ts`. Unblocking condition: T-P6-293 `done`, or that file given to this task. The work is finished on branch `tsl/O7-mapped-once`, on top of `tsl/O7-one-visit` (T-P6-335, T-P6-381).
- One line of that file must change: the named kill `structural.ts|certain(() => ctx.adapter.indexInfos(type)).length === 0 &&` in `panic-packages/rest` is pinned at read 34, and the mapper now makes 33 reads there. Read 29 is right: with the `certain` removed, reads 29 and 30 fail and no other of the 33 does. On main read 34 fails for no change: the pin is empty there already.
- `packages/front/src/types/collect.ts` leaves `touches`: it needed no change.

### 2026-12-26T22:30Z · obj-O7 · blocked → claimed
- The orchestrator shares `packages/front/test/lower-panic.test.ts` with T-P6-293 for line 314 only, the one number `read: 34` → `read: 29`. Reason: T-P6-293 changes only lines 709 and 714, so git merges both. Nothing else in the file is covered.
