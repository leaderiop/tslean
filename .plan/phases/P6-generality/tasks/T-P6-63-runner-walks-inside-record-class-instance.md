---
id: T-P6-63
title: "The DRT runner looks inside an instance of a class for erased facts (an accessor, symbol keys, a hole, a nested instance), so an instance compared by its record hides none"
phase: P6
lane: drt
status: claimed
owner: wf95-impl-T-P6-63
claimed_at: 2026-12-16T13:46:15Z
size: S
priority: critical-path
depends_on: [T-P6-49]
human_gate: null
touches:
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/instance-walk*.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/behaviors/006-p4-drt.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-323
---

# T-P6-63 — The DRT runner looks inside an instance of a class for erased facts, so an instance compared by its record hides none

> **Status:** `todo` · **Size:** S · **Lane:** drt · **Priority:** critical-path
> **Depends on:** [T-P6-49](T-P6-49-drt-record-class-members.md)
> **Filed by:** T-P6-49 (wf88-impl-T-P6-49). `packages/drt/src/tsrunner.ts` was held by T-P2-143 when T-P6-49 ran, so T-P6-49 could not change it.

## Goal

The runner's erasure walk (`erasedIn`/`visit` in `packages/drt/src/tsrunner.ts`) reports an `instance` fact for a class instance and then descends into its own properties as it does for a plain object, so the facts inside it (an own accessor, symbol keys, an array hole, a nested instance) are reported too.

## Why

Since T-P6-49 an `instance` fact is dropped where the declared type reads the record of the instance's class (an admitted record class, `recordClassPaths` in `packages/drt/src/compare.ts`): the instance is compared by its own data properties. The walk returns at the instance without entering it, so a fact inside it is never reported, and once the instance fact is dropped nothing signals it: the structured clone turns a nested instance into a plain object and drops a hole or an accessor's identity. A record class's fields are typed and built by admitted code, so no corpus program reaches this today; it is a blind spot T-P6-49 states in `BLIND_SPOTS`, which this task removes.

## Read first

- `packages/drt/src/tsrunner.ts` `visit` (the `instance` branch returns early)
- `packages/drt/src/run.ts` `recordClassInstance`, `BLIND_SPOTS` (the T-P6-49 line on instances)
- the T-P6-49 handoff log

## Deliverables

- the walk descends into an instance after reporting it (bounded as today: depth, node budget, `MAX_FACTS`)
- tests: a record-class instance whose field holds a non-record instance, or carries an own accessor or a symbol key, still diverges with that fact
- the T-P6-49 `BLIND_SPOTS` line narrowed (the prototype is still compared by name)

## Acceptance criteria

- [ ] a test per nested fact kind (nested instance, accessor, symbol keys, hole) inside an accepted instance → a `shape` violation naming its path
- [ ] the existing `instance` facts keep their wording and order where nothing is nested (packages/drt suite green)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- The Effect data-class path (`state.isData`, T-P5-03c) already enters a data instance: keep its behaviour.
- The fact order is pinned by tests (deviation 5b in `packages/drt/test/run.test.ts`).

## Out of scope

- Comparing the prototype by identity instead of by constructor name.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
