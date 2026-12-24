---
id: T-P6-147
title: "A union or an intersection with an optional field of an Object.prototype name, mapped at its use, still reads it as absent"
phase: P6
lane: front
status: in-progress
owner: wf151-impl-T-P6-147
claimed_at: 2026-12-24T23:30Z
size: S
priority: critical-path
depends_on: [T-P6-108, T-P6-144]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/test/object-prototype-field.test.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-383
---

# T-P6-147 — `Object.prototype` names in a union or an intersection mapped at its use

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf146-impl-T-P6-144`. The fix is in `map-type.ts`, which T-P6-108 held.

## Goal
No extracted function reads a field as absent when the object inherits a member of that name from `Object.prototype`, whatever type spells the field.

## Why
A silent wrong translation, left over from T-P6-144. That task refuses the record of an interface, a class, a type literal and a generic instance, and refuses the row of an alias of a union or an intersection. `mapUnion` and `mapIntersection` build their own records and do not ask, so a function that uses such a type maps it again:

```ts
export type C = { readonly a: number } & { readonly hasOwnProperty?: (k: string) => boolean }
export const w = (c: C): boolean => c.hasOwnProperty === undefined
export const m = (): boolean => w({ a: 1 })
```

Measured on the branch of T-P6-144: `t:C` is refused `TSL-E310`, `w` and `m` are `extracted`; Node gives `m() === false`, because the read finds `Object.prototype.hasOwnProperty`. The union `{ _tag: "a"; hasOwnProperty?: … } | { _tag: "b"; … }` has the same outcome: the function that tests `c._tag === "a" ? c.hasOwnProperty === undefined : false` is `extracted`. Outcomes were measured; the Lean was not evaluated.

## Read first
- `inheritedFieldRefusal` in `packages/front/src/types/structural.ts`; the member loop of `mapUnion` and the merge of `mapIntersection` in `packages/front/src/types/map-type.ts`; the refusal pass of `packages/front/src/types/collect.ts` before the transitive one

## Instructions
1. Call `inheritedFieldRefusal` on each field of a union's variant (inside the transaction: the pre-registered name must not survive) and on the merged fields of an intersection (a field one member requires is required).
2. Then see which part of the collection pass of T-P6-144 is still reached, and remove the rest.
3. State the rule beside `TSL-E310` in EL-COMP-007 §10, which T-P6-108 also held: reserve the CCR and amend the touches.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/object-prototype-field.test.ts` → exit 0, red before the fix: a function over an inline and a named union and intersection with such a field is refused; another name is extracted
- [ ] Hand-applied mutants of each new call are killed
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `k in x` and other reads that name no field.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
