---
id: T-P6-349
title: "An unnamed union whose variants are some of a named union's is the named one in its module and its own type in another: Lean rejects the caller"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-27
size: M
priority: normal
depends_on: [T-P6-279, T-P6-295]
human_gate: null
touches:
  - "packages/front/test/subset-of-a-named-union.test.ts"
  - "packages/front/test/unknown-field-by-union-key.test.ts"
  - "packages/front/test/fixtures/unknown-field-by-union-key/input.ts"
  - "packages/translate/test/subset-of-a-named-union.test.ts"
  - "packages/translate/test/fixtures/subset-of-a-named-union/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-024]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-349 — a union that is part of a named union

> **Filed 2026-12-26 by wf191-rev-T-P6-295**, from a probe of the review of T-P6-295. The same on the tree before that task. Loud: the caller's module fails in Lean.

## Goal
A union has one TSIR type in every module, whatever other unions the module declares.

## Why
```ts
// shared.ts
export function mk(n: number): { readonly k: "leaf"; readonly n: number } | { readonly k: "none" } { return n > 1 ? { k: "leaf", n } : { k: "none" } }
export type Shape = { readonly k: "leaf"; readonly n: number } | { readonly k: "none" } | { readonly k: "more"; readonly s: string }
export function area(s: Shape): number { return s.k === "leaf" ? s.n : s.k === "none" ? 3 : s.s.length }
// user.ts
import { area, mk } from "./shared.ts"
export function widen(n: number): number { return area(mk(n)) }
```
In `shared.ts` the result of `mk` is `Union_Shape`: `namedUnionOf` takes a named union that has every variant wanted, because a value of it narrowed by control flow is still that value. In `user.ts`, which has no `Shape`, the same result is a union of two variants. The call converts it to `Shape`, and Lean says "has type `Union_leaf_none_…` but is expected to have type `Shared.Union_Shape`". T-P6-295 gives two declarations of one union one Lean type; these are declarations of two unions.

## Read first
- `packages/front/src/types/structural.ts`: `namedUnionOf`
- `packages/front/src/types/map-type.ts`: `mapUnion`, `declaredUnionOf`
- `packages/translate/src/shapes.ts`: what makes two unions one

## Instructions
1. Red first: the program above; a parameter, a field, a constant and a list in the place of the result; and a value of `Shape` narrowed by a test, which must keep the type of the value.
2. Tell a type that is written from a type that control flow narrowed. The first has its own variants, the second the union of the value. Do not make the answer depend on the declarations of the module.
3. List every golden that changes, with the reason.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/subset-of-a-named-union.test.ts packages/translate/test/subset-of-a-named-union.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Two declarations of one union (T-P6-295); a member of a union that no alias declares (T-P6-279).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T02:50Z · obj-O1-277 · plan amendment (PROTOCOL §6.3)
- `touches` −= `packages/front/src/types/map-type.ts`, `packages/front/src/types/structural.ts` for now, by a decision of the orchestrator: T-P6-277 goes first and this task rebases over it. `obj-O5` goes on in its own worktree and adds the files back as shared after the claim of T-P6-277.

### 2026-12-27T04:10Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- One branch, `tsl/O5-one-type-of-a-union`, and one handoff, in T-P6-279, for T-P6-279, T-P6-305, T-P6-349, T-P6-398 and T-P6-341 (decision of the orchestrator after the review of slice 1).
- `program-unions.ts` goes; `types/map-type.ts` and `types/structural.ts` are held by T-P6-279 again.

### 2026-12-27T02:05Z · obj-O5 · claimed → review
Slice 1 of O5: the handoff is in T-P6-279.

### 2026-12-27T02:36Z · obj-O5-rev-1 · review → in-progress
Changes requested: the findings are in T-P6-279.

### 2026-12-27T14:09Z · obj-O5 · in-progress → review
The handoff is in T-P6-279: one branch, `tsl/O5-one-type-of-a-union`, and one entry for the five tasks, with the results of this task's commands.

### 2026-12-27T17:28Z · obj-O5-rev-1 · review → done (approved)
The review and the gate of the slice are in T-P6-279.
