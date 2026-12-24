---
id: T-P6-147
title: "A union or an intersection with an optional field of an Object.prototype name, mapped at its use, still reads it as absent"
phase: P6
lane: front
status: done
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
- [x] `npx vitest run packages/front/test/object-prototype-field.test.ts` → exit 0, red before the fix: a function over an inline and a named union and intersection with such a field is refused; another name is extracted
- [x] Hand-applied mutants of each new call are killed
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `k in x` and other reads that name no field.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T23:42Z · wf151-impl-T-P6-147 · in-progress → review
- Did: `mapDiscriminatedUnion` asks `inheritedFieldRefusal` of the fields of each variant, through its transaction (so the pre-registered name is rolled back); `mapIntersection` asks it of the merged fields. EL-COMP-007 1.41 §10 states the rule of T-P6-144 and this task, with the counterexample (CCR-EL-383).
- Acceptance:
  - `npx vitest run packages/front/test/object-prototype-field.test.ts` → exit 0, 20 passed. On the `map-type.ts` of `main`, the first draft of the file: 6 failed; one of them ("a field one member of the intersection requires is read") failed for its own spelling, a call of a record field (`TSL-E214`), since corrected.
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 goldens byte-identical.
  - `npx vitest run packages/front` → not run by the implementer (§9.2), left unticked.
  - `pnpm check` → deferred to the sentinel (§9.2).
- Affected files: 31 test files (types, unions, intersections, record identity, `lower-panic*`, exactness, realm, three of `translate`) → exit 0, 1372 passed.
- Cheap gates, each exit 0: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs` and its `--touches-diff T-P6-147`, `check-registries`, `check-links`, `check-ccr`, `--check` of `gen-corpus-lean` and `gen-loop-examples`, check-steps 71-census-freshness, 71-tsir-determinism, 73-assumptions.
- Tree: base `61e82e372`, code commit `48d0b36cc`.
- Baseline-only: not measured (no full check).
- Probes: 10 hand mutants, 10 killed by the test file.
  - the call for a union removed; the failure of a member not returned → "a reader … union"
  - only the first field of a variant asked → "the name of a refused recursive union"
  - the refusal returned with no rollback → "a reader … union", "the name of a refused recursive union"
  - the union not named in the message → "the alias of a union"
  - the call for an intersection removed; only its first field asked → "a reader … intersection", "the caller of a reader"
  - each member's own optionality asked instead of the merged one; the merged field optional as its last member is; as its first is → "a field one member of the intersection requires is read"
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: this entry.
- Deviations:
  1. Instruction 2, second half: the collection pass is still reached for an interface, a class and the type literal of an alias, and its search for the union of a variant no longer is. T-P6-148 holds `collect.ts`, so the removal is filed as T-P6-162 (§6 step 3c). The dead part is harmless.
  2. The touches gained the two spec files in the claim commit (instruction 3).
- Open: T-P6-162. Seen, not of this task: a tagged union with a field `U | null` of itself is `TSL-E118`, with or without such a name.
- Next: a refused alias of an intersection now carries one `TSL-E310`, at its statement, not two.

### 2026-12-24T23:59Z · wf151-rev-T-P6-147 · review → done
- Verdict: approved, merged under §9.2.
- Acceptance, re-run on the branch rebased onto `b15300527` (the later commits of `main` are plan commits only):
  - `npx vitest run packages/front/test/object-prototype-field.test.ts` → exit 0, 21 passed (one row added, below).
  - `gen-tsir-goldens.mjs --check` → exit 0.
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 224 files, 10103 passed; record `e38834f74a1afe04`.
  - `pnpm check` → deferred to the sentinel (§9.2).
- Gate, each exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan` and `--touches-diff T-P6-147`, `check-registries`, `check-links`, `check-ccr`, `--check` of `gen-corpus-lean` and `gen-loop-examples`, check-steps 71-census-freshness, 71-tsir-determinism, 73-assumptions; the static steps of §9.2 rule 3 → exit 3, their pass; the 8 cross-package test files the wave names → exit 0, 312 passed.
- Mutations: 16 hand mutants of the two calls. On the file as handed over 11 were killed and 5 survived: the first variant only; the last field only (union, intersection); an intersection of two members only; a tag `_tag` only; and `usable` left true, which would declare a union without its refused variant. The reviewer added the row "every member and every field is asked, whatever the tag"; 16 of 16 are killed with it.
- Probes: 23 shapes on this branch and on the `map-type.ts` of the base. A nilable, generic or boolean-tagged union, a generic or three-member intersection, one in an array and one in a return type were `extracted` on the base and are `TSL-E310` here. A required `constructor: number` or `number | null` stays `extracted`. No shape reads such a field as absent. Node prints `false` for the counterexample of the spec.
- Deviations: both accepted. T-P6-162 is filed, and T-P6-EXIT depends on it; `mapSchemaUnionMembers`, the one other path that builds variants, writes only required fields whose types cannot admit `undefined` (read in `schema.ts`).
- R4: the goldens, the Lean corpus and the loop examples are unchanged; no digest run is needed.
- Baseline-only: not measured (no full check). Flakes: none.

### 2026-12-24T23:59Z · wf151-rev-T-P6-147 · done (correction of the entry above)
- Mutations: on the file as handed over 10 of the 16 were killed and 6 survived, not 11 and 5: the last field only counts twice, for the union and for the intersection. With the added row 16 of 16 are killed.
- Probes: 22 of the 23 shapes gave an outcome; one was ill-typed (`TSL-E001`) and judged nothing.
