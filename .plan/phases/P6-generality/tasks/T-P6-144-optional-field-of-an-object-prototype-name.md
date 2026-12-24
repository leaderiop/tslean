---
id: T-P6-144
title: "An optional field named as an Object.prototype member is read as absent where the object inherits it"
phase: P6
lane: front
status: done
owner: wf146-impl-T-P6-144
claimed_at: 2026-12-24T19:05Z
size: S
priority: critical-path
depends_on: [T-P6-120]
human_gate: null
touches:
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/test/object-prototype-field.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-144 — an optional field that `Object.prototype` supplies

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf145-rev-T-P6-120`, which met it while probing optional fields of a merged class. No class is involved.

## Goal
No extracted function reads an optional field as absent when the object inherits a member of that name from `Object.prototype`.

## Why
A silent wrong translation. TypeScript accepts:

```ts
export interface C { readonly hasOwnProperty?: (k: string) => boolean }
const v = (c: C): boolean => c.hasOwnProperty === undefined
export const w = (): boolean => v({})
```

Everything is `extracted`. The Lean builds `{ hasOwnProperty := none }` and returns `(c.hasOwnProperty).isNone`, which is true; Node gives `false`, because the read finds `Object.prototype.hasOwnProperty`.

- `extracted` too, with Node `false`: `propertyIsEnumerable`, `toLocaleString`, and `"__proto__"` read as `c["__proto__"]`.
- Refused already: `toString` and `valueOf` (`TSL-E310`), `isPrototypeOf` with its library type (`TSL-E100`, for the parameter type `Object`).
- The same holds for a class merged with such an interface (`new C()`).

Measured on the branch of T-P6-120 rebased onto `9539f4fe8`: outcomes and Lean text; the Lean was not evaluated.

## Read first
- `isRealmMember` and `accessorRefusal` in `packages/front/src/ownership/realm.ts`, and their two uses in `types/structural.ts` and `types/collect.ts`; `objectPrototypeKeys` in the Lean library (T-P2-158), the list of names

## Instructions
1. Refuse a record type with an optional field of a name that `Object.prototype` has, located at the type. Compare the complete list of names with the running Node in the test.
2. Say what happens to a required field of such a name: every object of the type has its own, unless it was widened from one that has not.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/object-prototype-field.test.ts` → exit 0, red before the fix: each name of `Object.prototype` as an optional field (interface, type literal, merged class) is refused; another name is extracted
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A member that a class prototype supplies (T-P6-141).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T19:27Z · wf146-impl-T-P6-144 · in-progress → review
- Did: `inheritedFieldRefusal` and `OBJECT_PROTOTYPE_NAMES` (12 names) in `types/structural.ts`, asked for each field of an object type; one pass in `types/collect.ts`, before the transitive refusal, asks it for every collected record (interface, class, merged class, type literal, variant of a named union, intersection). `TSL-E310`, naming the field, located at the type. New test file, 15 tests.
- Instruction 2, a required field of such a name:
  - It is refused too when it admits `undefined`: `const e = { n: 1 }; v(e)` for `v = (c: { toLocaleString: (() => string) | undefined })` was `extracted` and its Lean text filled the field with `none`. The same silent error, so the rule covers it.
  - Otherwise it is kept. An object without the key widened to it is `extracted` by the front end and refused by the translator (`TSL-E512`, "has no conversion"; measured for a parameter, a local and a spread, not a committed test). `{}` itself is refused `TSL-E214` (tested).
- Acceptance:
  - `npx vitest run packages/front/test/object-prototype-field.test.ts` → exit 0, 15 passed; on the `types/` of `main`: 13 failed. Each of the 12 names, compared with the running Node, as an optional field of an interface, a type literal and a merged class: the reader is `refused TSL-E310`; `own` and `hasOwn` are `extracted`.
  - `npx vitest run packages/front` → not run by the implementer (§9.2): the reviewer's pre-merge gate, left unticked.
  - `pnpm check` → deferred to the sentinel (§9.2).
- Affected files: 85 front test files (every one that names the mapper, `TSL-E310` or one of the names, plus `types` and `lower-panic`) → 6072 passed, before the last edit of `collect.ts`; after it, on the rebased tree, 17 files (`types`, `type-decl-spans`, `record-identity`, the four `lower-panic*`, the class and ownership files, `vitest-projects`) → 1203 passed.
- Cheap gates on the rebased tree, each exit 0: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-144`, `--check` of `gen-tsir-goldens`, `gen-corpus-lean` and `gen-loop-examples`, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness`.
- Tree: base `1d3b25713`, code commit `68543d143`
- Baseline-only: not measured (no full check).
- Probes: 13 hand mutants, 13 killed by the new file. A name dropped → "knows every name"; name test removed → `hasOwn` in the three forms; optional arm → the three forms; `undefined` arm → "admits undefined"; `null` counted, and every required field refused → "kept where it does not"; call in `structural.ts` removed → type literal, inline, nested, `Partial`, generic; collection pass disabled → interface, merged class, class; its `refused` guard → "another cause"; the union anchor → "alias of a union"; the site → "named and located"; not marked refused → interface; not published → "named and located".
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: this entry.
- Deviations:
  1. **The Goal is not fully met: a function over a union or an intersection with such a field is still `extracted`.** The row of the alias is refused, but `mapUnion` and `mapIntersection` map the type again at its use, in `map-type.ts`, which T-P6-108 holds (§6 step 3c). Filed as T-P6-147, critical path, after T-P6-108.
  2. The row of a non-merged class stays `extracted` while its record and readers are refused: T-P6-130.
  3. No spec change: EL-COMP-007 §10 does not state the rule yet (T-P6-108 holds the file; instruction 3 of T-P6-147).
- Open: T-P6-147.
- Next: an alias of a type literal or of an intersection carries two `TSL-E310` diagnostics, the record's (which names the field) and the alias's as its dependent.

### 2026-12-24T19:38Z · wf146-rev-T-P6-144 · review → done (approved, merged under §9.2)
- Verdict: approved. The diff is inside the touches and no tracker is touched. Tree `03c820fbc`, first review tree.
- Acceptance:
  - `npx vitest run packages/front/test/object-prototype-field.test.ts` → exit 0, 15 passed.
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 9853 passed, 215 files (record 1d26d0a3c544df3b, load 33).
  - `pnpm check` → deferred to the sentinel (§9.2).
- Pre-merge gate, each exit 0: the eight cross-package files the wave names (312 passed); `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan` and its `--touches-diff T-P6-144`; `--check` of the goldens, corpus and loop generators (R4: nothing to regenerate); check-steps 71-census-freshness, 71-tsir-determinism, 73-assumptions.
- Mutants: 13 of the reviewer's own, 12 killed. The survivor swapped "is optional" and "admits `undefined`" in the message; two assertions added by the reviewer kill it (2 failed).
- Probes, extracted and translated (24 programs): an inherited, picked, mapped, destructured, imported, recursive, array-element, generic-function and subclass field of such a name is refused with its reader. A required field of type `unknown` is kept; `u`, which widens an object without the key to it, is refused `TSL-E512`.
- Deviations judged:
  1. Goal only partly met for a union or an intersection mapped at its use: reproduced. Over `{ a: number } & { hasOwnProperty?: … }` the reader and its caller are `extracted` and emitted by the translator, so the silent error remains there; over a tagged union the reader is `extracted` and the translator refuses the direct read of my two probes with `TSL-E500`. Accepted: the file is held by T-P6-108, the acceptance lines do not ask for it, and T-P6-147 is filed, critical path.
  2. The refusal of a required field that admits `undefined` is the same error and answers instruction 2. Accepted.
  3. The row of a non-merged class: reproduced (`C extracted`, its reader refused); T-P6-130. Accepted.
- `main` moved three times before the merge:
  1. T-P6-108 (the same package): rebased, everything above run again, `packages/front` → exit 0, 9865 passed, 216 files (record 9a6c96bb528a59d6). Its new form is covered: `string | R`, with `R` an interface or a type literal with such a field, is refused with its reader (probe).
  2. T-P6-130 and T-TRK-54: rebased, and only what they can affect run again (§9.2 item 3): 22 files (this task's, the class files, `types`, `lower-panic*`, `type-decl-spans`, `record-identity`, `vitest-projects`, `translate-form-guard`) → exit 0, 715 passed; typecheck, hygiene, the three generators' `--check`, 71-census-freshness → exit 0.
  3. T-P6-146 (`packages/translate/src/types.ts` and its test only, nothing the front reads): rebased; this task's test, `no-codec-agreement`, typecheck and the corpus `--check` → exit 0.
- Baseline-only: not measured (no full check).
- Flakes: none.
- Open: T-P6-147.
