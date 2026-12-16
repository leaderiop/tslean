---
id: T-P6-48
title: "A class the lowering refuses is refused where another module names its type, not mapped structurally"
phase: P6
lane: front
status: in-progress
owner: wf93-impl-T-P6-48
claimed_at: 2026-12-16T09:56:27Z
size: S
priority: normal
depends_on: [T-P6-05, T-P6-06, T-P6-47]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/class-type-positions.test.ts"
  - "packages/front/test/fixtures/class-type-positions/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: null
---

# T-P6-48 — A class the lowering refuses is refused where another module names its type, not mapped structurally

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-05](T-P6-05-class-type-positions.md), [T-P6-06](T-P6-06-class-heritage.md)
> **Filed by:** T-P6-06 (wf77-impl-T-P6-06), found while probing class heritage across modules.

## Goal

T-P6-05's rule holds across modules: a class the class lowering refuses (`recordClassShape` returns a refusal) is refused TSL-E107 naming the lowering's code at every use of its type, also where another module imports the class and names its type.

## Why

T-P6-05 caches the class refusal under the class's NAME in the type mapper (`caches(ctx).aliases.set(entry.name, refusal)`, pass 4 of `collectTypeDeclsOnce`), so a use in the class's own module re-refuses. Probed on main `914d73d69` (2026-12-14): with `a.ts` declaring `export class Counter { count = 0 }` (refused TSL-E121, a mutable field) and `b.ts` declaring `import { Counter } from "./a.ts"; export function c(k: Counter): number { return k.count }`, the outcome of `v:b.ts#c` is `extracted`: the instance type is mapped structurally as the record `{ count }`. In the same module the same function is refused TSL-E107. An error class (T-P6-06) used as a type in another module is refused TSL-E101 there (its `cause: unknown` field), not TSL-E107. The verdict of a declaration then depends on which module names the class.

## Read first

- `packages/front/src/types.ts` pass 4 (`classRefusals`, `caches(ctx).aliases`) and how a type reference resolves to a class across modules
- [T-P6-05](T-P6-05-class-type-positions.md) and its tests `packages/front/test/class-type-positions.test.ts`

## Deliverables

- the class refusal is found by the class's declaration (symbol), not by its name in one module, so every module's use refuses with it
- a two-module fixture under `packages/front/test/fixtures/class-type-positions/` and its test

## Instructions

1. Reproduce with the two-module fixture above (a refused record class, and an error class of T-P6-06, used as a parameter type in another module).
2. Key the refusal by the declaration (or its symbol id), and look it up where a type reference resolves to a class declaration.
3. Regenerate the generality census if the outcomes move.

## Acceptance criteria

- [ ] the cross-module use of a refused class is refused TSL-E107 naming the class's code — `pnpm vitest run packages/front/test/class-type-positions.test.ts` → exit 0
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `depends_on` += T-P6-47 (§8.1 rule 3: same-function overlap, ordered, not shared). Reason (judge): Unchanged list. Add `depends_on` T-P6-47: both decide the class verdict at the same `mapType` and class-refusal cache lookup (`caches(ctx).aliases`), a same-function overlap that §8.1 rule 3 orders and does not share.
