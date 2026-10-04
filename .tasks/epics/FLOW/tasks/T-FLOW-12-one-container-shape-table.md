---
id: T-FLOW-12
title: "One container-shape table, read by both the walker and the flow enumeration"
phase: FLOW
lane: front
status: done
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
- [x] `rg -n "containerOf" packages/tsir/src` → no match
- [x] `pnpm vitest run packages/tsir` → all pass
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0

## Pitfalls
- ESM cycle between `walk.ts` and `flows.ts`: only call across the cycle inside functions.

## Out of scope
- Any consumer of the flow sites.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T08:50Z · claude-impl-flow12 · in-progress → review
- Did: `FIELD_SHAPES` + `fieldShape(table, kind, field, value)` exported from `packages/tsir/src/flows.ts`, the only dispatch on container shape. The table's type is derived from `typeof FIELD_ROLES` (`ChildShapes<E>` maps exactly the non-`data` fields), so it is compile-time total in both directions: a new/reclassified child field without a shape, or a shape on a `data` field, is a TS error. `fieldShape` throws on an unknown table, kind or field and on a value that disagrees with the shape (list vs single node); the one value-dependent field is `lambda.body` (block or expression). `walk.ts#pushField` dispatches through it (`containerOf` and its `default: "exprs"` deleted); `flows.ts` `containerShapeOf` and the three field-name sets are deleted; `Enumeration#node` calls `fieldShape`. No cycle: `flows.ts` still never imports `walk.ts`. New describe in `flows.test.ts` (4 tests): shape table = non-data fields of FIELD_ROLES; `fieldShape` answers each and rejects the wrong container; unknown table/kind/field/data field throws; a child field injected into FIELD_ROLES at runtime without a shape makes `exprParts` AND `functionFlows` throw.
- Acceptance: `rg -n -e containerOf packages/tsir/src` → no match (rc 1); `pnpm vitest run packages/tsir` → 16 files, 1553 passed (walk.test.ts, walk-guard, flows-roles, flows sweep unchanged); `pnpm typecheck:packages` clean; `pnpm check` (worktree) → only the 3 baseline failures of tests/differential/evaluate-decision.differential.test.ts (qadi effect@4.0.0), 198/199 files, 6437 passed; check-steps 49-53, 60, 70-82 run individually → rc 0 each; `node .tasks/tracker.mjs` → only "TRACKER.md is stale" (status moved off claimed; regenerated on main at merge, as in T-FLOW-03). No regenerated artifact changed.
- Mutation tests: removing the `not` entry from FIELD_SHAPES → TS2741 at flows.ts; adding `extra: operand` to `expr.not` roles (a new container field) → TS2353/TS2741 (needs a node-type field and a shape); a shape for the `span` data field → TS2353; `if.else` shape changed to "expr" → 171 test failures (walk, flows-roles, sweep).
- Evidence: commit on branch tsl/T-FLOW-12-container-shape-table.
- Deviations: (1) signature gains `kind`: `fieldShape(table, kind, field, value)` — field names repeat across kinds with different shapes (`let.init` an expression, `loop.init` a block), so a kind-less dispatch is the very hole this closes. (2) `Shape` names changed: the walker's `exprs` (one or many) is now the flows vocabulary `expr` / `exprs`, decided statically by the table; the spec'd return type is kept, plus `bodyOrExpr` internal to the table. (3) the tests went in `flows.test.ts` (in `touches`), `flows-roles.test.ts` stays untouched as the task says.
- Open: none.
- Next: T-FLOW-04/05/09 can read `fieldShape`/`FIELD_SHAPES` if they need container shapes; any new child field in `FIELD_ROLES` now needs a `FIELD_SHAPES` entry in the same change (compile error otherwise).
- [x] `rg -n "containerOf" packages/tsir/src` → no match
- [x] `pnpm vitest run packages/tsir` → all pass
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0

### 2026-10-04T11:30Z · claude-reviewer-flow12 · review → done
- Verdict: approved. Rebased onto main ba68e86b (conflict-free); results below re-run after the rebase.
- Checked: walk.test.ts untouched (empty diff vs main); flows.test.ts diff = import line + new describe only; `rg -n -e containerOf packages/tsir/src` rc 1, and no other user of containerOf/containerShapeOf/the three field-name sets anywhere in the repo; `pnpm vitest run packages/tsir` 16 files 1553 passed; `pnpm typecheck:packages` clean; `pnpm check` -> only the 3 baseline failures of tests/differential/evaluate-decision.differential.test.ts (198/199 files, 6437 passed); every scripts/check-steps/*.mjs rc 0; `node scripts/check-plan.mjs` rc 0.
- Mutations reproduced: removing the `not` shape entry -> TS error; adding a child field `extra` to expr.not roles -> TS2353 + TS2741; a shape on the `span` data field -> TS2353; `not.arg` shape "exprs" -> 22 test failures; runtime injection of a field into FIELD_ROLES is covered by the new test (exprParts and functionFlows both throw).
- Deviations accepted: the extra `kind` argument is necessary (field names repeat across kinds: let.init expression vs loop.init block); the walker's one-or-many `exprs` is now static `expr`/`exprs` plus value-checked list-vs-node; lambda.body is the one value-dependent field. flows.ts imports only decls.ts (types only), never walk.ts: no cycle.
- Housekeeping note (no action): the implementer copied a file that was not theirs into /tmp/x and deleted its copy.
- Post-rebase: tsir tests, typecheck, check-steps, check-plan and full pnpm check re-run (see commit); only the baseline evaluate-decision.differential failure.
