---
id: T-P3-02
title: "Local mutation analysis and the live-iteration rule"
phase: P3
lane: front
status: claimed
owner: omp-lean-p1-06
claimed_at: 2026-09-28T07:30Z
size: L
priority: normal
depends_on: [T-P3-01, T-P0-07]
human_gate: null
touches:
  - "packages/front/src/ownership/local.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-C1]
adrs: [ADR-EL-012, ADR-EL-010]
evidence: []
---

# T-P3-02 — Local mutation analysis and the live-iteration rule

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-01](T-P3-01-ownership-spec.md), [T-P0-07](../../P0-front-end/tasks/T-P0-07-lower-statements.md)
> **Unblocks:** [T-P3-05](T-P3-05-backward-functions.md), [T-P3-06](T-P3-06-callbacks-realm.md), [T-P3-08](T-P3-08-ownership-integration.md)

## Goal

Mutation of `let` locals and of arrays/objects **allocated in the same function that haven't escaped** is accepted (the translator uses `let mut` / functional updates). Mutating a parameter's or a captured value's fields is marked for T-P3-05 or refused. A `for…of` whose body can mutate the iterated array is refused (JS iteration is live, the Lean `for` is a snapshot).

## Why

This is the most common legitimate mutation pattern in business TS (build up a local result). It's also what the legacy idiom resynthesizers approximated one pattern at a time.

## Read first

- `spec/components/007-ownership-tier1.md`
- TSIR `assign`/`Place`

## Deliverables

- `local.ts` (escape analysis: a value escapes when it's returned, stored into another value, captured by a lambda that escapes, or passed to an external/unknown callee)
- tests

## Instructions

1. Escape is flow-insensitive in v0 (any escape anywhere → no local mutation after allocation), which is simple and sound.

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/ownership-local.test.ts` passes
- [ ] the qadi `groupByFirst`/`roleNames`-style local builders are accepted (point at the qadi functions in the test comments)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `arr.push(x)` inside `for (const y of arr)`: that's the live-iteration case, refuse it.

## Out of scope

- Parameter mutation (T-P3-05)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
