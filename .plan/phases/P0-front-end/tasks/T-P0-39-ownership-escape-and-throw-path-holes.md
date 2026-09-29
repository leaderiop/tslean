---
id: T-P0-39
title: "Ownership passes still miss two silent-wrong-meaning shapes: escape into a primitive-typed call (`arr.push(item)`) and a throw before the first mutation inside a loop"
phase: P0
lane: front
status: claimed
owner: omp-front-39
claimed_at: 2026-09-29T14:52:00Z
size: S
priority: critical-path
depends_on: [T-P0-38]
human_gate: null
touches:
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/ownership/params.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/fixtures/ownership-local/input.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-39 — Close two ownership-pass holes before T-P3-08 wires them

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** critical-path
> **Depends on:** T-P0-38 · **Blocks:** T-P3-08 (added to its `depends_on`)

## Goal

Every shape below is refused by the ownership passes with the code named. Today each is silently accepted; the passes are not wired into extraction yet (`grep analyzeLocalMutation packages/*/src` has no caller), so nothing wrong is emitted today, but the moment T-P3-08 wires them each becomes a silently wrong meaning (JS keeps the alias / the partial mutation, the Lean value model does not).

## Why (probed 2026-09-29 by the T-P0-38 reviewer, `extractProgram` then the pass, scratch fixture deleted)

1. **`local.ts` escape analysis skips primitive-typed calls** (`scanExpr` returns at `isPrimitiveExpr(expr)` before it looks at the arguments of a call). `Array#push` / `unshift` return `number`, so the pushed local never escapes:

   ```ts
   export const e2d = (): Item[] => { const item: Item = { n: 0 }; const arr: Item[] = []; arr.push(item); item.n = 5; return arr }
   // JS: arr[0].n === 5 (same object). No TSL-E300 reported. Control: `bag.items.concat([item])` (array result) then `item.n = 5` DOES report TSL-E300.
   ```

   Expected: TSL-E300 (an argument that flows by reference into a receiver-mutating or unknown call escapes whatever the call returns); only reads of primitive-typed FIELD/INDEX chains and pure library calls are exempt.
2. **`params.ts` throw-path rule is span-ordered, blind to loop back-edges**: a throw positioned BEFORE the first parameter mutation, inside a loop that then mutates, runs after the mutation on the second iteration:

   ```ts
   const boom = (n: number): number => { if (n < 0) { throw { tag: "neg" } } return n }
   export const c6 = (b: Box): void => { for (let i = 0; i < 2; i = i + 1) { boom(b.n - 1); b.n = b.n - 1 } }
   // JS with b.n = 1: iteration 1 ok, b.n = 0; iteration 2 boom(-1) throws with b.n === 0 kept. Reported: TSL-E301 only, no TSL-E307.
   ```

   Expected: TSL-E307 when a throwing statement/call shares a loop body with a parameter mutation (in either order).

Accepted v0 limit (NOT part of this task): `params.ts` last-use ignores a write through a place root (`x.f = 1` after `f(x)`): any later READ of `x` is a `var` reference and IS counted, aliases are TSL-E300 (`const y = x` probe), and a write with no later read is a dead store, so no wrong meaning is reachable.

## Deliverables

- both fixed with tests failing first (fixture functions above + one per receiver-mutating method: push, unshift, splice, set, add);
- census: `pnpm check` green; no golden changes expected (passes are not wired).

## Acceptance criteria

- [ ] `e2d` and `c6` probes report TSL-E300 / TSL-E307 (front-end tests, fail before)
- [ ] `pnpm check` exit 0

## Out of scope

- Wiring the passes (T-P3-08).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29 · omp-reviewer · created (finding of the T-P0-38 review)
- Evidence: probes above (reviewer scratch fixture; `analyzeLocalMutation` -> e2d clean, `analyzeParamOwnership` -> c6 E301 only).
