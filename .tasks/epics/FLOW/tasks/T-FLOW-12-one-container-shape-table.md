---
id: T-FLOW-12
title: "One container-shape table, read by both the walker and the flow enumeration"
phase: FLOW
lane: front
status: in-progress
owner: claude-impl-flow12
claimed_at: 2026-10-04T08:32Z
size: S
priority: normal
depends_on: [T-FLOW-03]
human_gate: null
touches:
  - "packages/tsir/src/walk.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/flows.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.1]
fulfils: []
relates: [T-FLOW-02]
---

# T-FLOW-12 — One container-shape table, read by both the walker and the flow enumeration

## Goal
What a non-`data` field of `FIELD_ROLES` holds (a single expression, an expression list, a statement block, a place, switch cases, object fields, object sources, array items) is decided in ONE place. A new container field cannot default to "expression list" in one of the two traversals and be handled correctly in the other.

## Why
T-FLOW-03 found two copies of the same dispatch: `containerOf` in `packages/tsir/src/walk.ts` (dispatches on the field name and DEFAULTS to `exprs`, so a new container field is walked wrongly unless a test happens to catch it) and `containerShapeOf` in `packages/tsir/src/flows.ts` (the flow enumeration; it THROWS on an unknown field, which the per-field sweep of `flows.test.ts` exercises). Both are keyed by `(table, field)` and must agree with `FIELD_ROLES`. T-FLOW-02's reviewer flagged the walker's default.

## Findings addressed
- C01.1 (part): totality of the traversals that enumerate flow positions rests on one shape table, not on two hand dispatches.

## Decision
- D-02 Decision 2: the role table is the single source for "which fields hold expressions"; this task extends it to "what shape".

## Read first
- `packages/tsir/src/walk.ts` (`containerOf`, `pushField`), `packages/tsir/src/flows.ts` (`containerShapeOf`, `Enumeration#node`).
- T-FLOW-03's handoff entry.

## Deliverables
- A single exported shape function (or a shape column of `FIELD_ROLES`) that throws on an unknown `(table, field)`; `walk.ts` and `flows.ts` both call it; `containerOf`'s `default: "exprs"` is gone.
- A test that every non-`data` field of `FIELD_ROLES` has a shape, and that a field unknown to the function throws in both traversals.

## Interface
```ts
// packages/tsir/src/flows.ts (or walk.ts): the only dispatch on container shape
export function fieldShape(table: RoleTable, field: string, value: unknown): "expr" | "exprs" | "block" | "place" | "cases" | "exprFields" | "sources" | "items"
```

## Instructions
1. Move `containerShapeOf` out of the enumeration (export it, mind the `walk.ts`/`flows.ts` import cycle rule: `walk.ts` must not read `flows.ts` at module top level).
2. Make `walk.ts#pushField` dispatch through it; delete `containerOf`.
3. Keep `walk.test.ts` untouched (shared with T-BLT-08).

## Tests replaced (deleted / moved)
- **New at the interface:** the shape-totality test above.
- **Deleted:** none.
- **Kept unchanged:** `walk.test.ts`, `walk-guard.test.ts`, `flows-roles.test.ts`, `flows.test.ts` sweep.

## Acceptance criteria
- [ ] `rg -n "containerOf" packages/tsir/src` → no match
- [ ] `pnpm vitest run packages/tsir` → all pass
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

## Pitfalls
- ESM cycle between `walk.ts` and `flows.ts`: only call across the cycle inside functions.

## Out of scope
- Any consumer of the flow sites.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
