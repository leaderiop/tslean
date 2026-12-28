---
id: T-P6-401
title: "A type predicate that says an optional key is never a present `undefined` is believed: a spread of the value gives the earlier key in Lean and `undefined` in Node"
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2026-12-27T15:03Z
size: S
priority: critical-path
depends_on: [T-P6-277]
human_gate: null
touches:
  - ".plan/OBJECTIVES.md"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/test/predicate-over-a-present-undefined.test.ts"
  - "packages/front/test/fixtures/predicate-over-a-present-undefined/**"
  - "packages/translate/test/predicate-over-a-present-undefined.test.ts"
  - "packages/translate/test/fixtures/predicate-over-a-present-undefined/**"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free-guard.test.ts"
  - "vitest.config.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - "spec/changes/CCR-EL-444.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-444
---

# T-P6-401 — a predicate over a key that may be `undefined`

> **Filed 2026-12-27 under PROTOCOL §6 step 5** by obj-O1-rev-277, from the review of T-P6-277. A false result, on `main` before T-P6-277 too.

## Goal
A value that a type predicate narrows from `{ k?: T | undefined }` to `{ k?: T }` is not read as one whose key is never a present `undefined`.

## Why
Under `exactOptionalPropertyTypes`:
```ts
type E = { readonly n?: number; readonly k: number }
type O = { readonly n?: number | undefined; readonly k: number }
interface Full { readonly n: number; readonly k: number }
function isE(x: O): x is E { return x.k === 1 }
//@ exact x
export function pred3(a: Full, x: O): Full { return isE(x) ? { ...a, ...x } : a }
```
`pred3({ n: 0, k: 0 }, { n: undefined, k: 1 })` is `{ n: undefined, k: 1 }` in Node and `{ n: 0, k: 1 }` in Lean. Measured with `runDrt` (seed 0x277, 80 cases): 8 divergences at 2c5ee0f3d, 7 with T-P6-277. The checker does not prove `isE`, and no assumption of the module says that it holds. The spread of an `O` is refused (`TSL-E216`); the predicate goes around that. A cast (`x as E`) does the same, and is recorded as an assumption (`a:cast.N`).

Since `tsir/0.19` the two types are two records, and the field of `O` has the marker `admitsUndefined`, so the front end can see the claim.

## Read first
- `packages/front/src/lower/claimed-results.ts`: `addsFieldsOnly`, `claimOfPredicate`: the comparison of two fields does not read the marker
- T-P6-262: the result of a module function that a predicate claims; EL-COMP-007 §6

## Instructions
1. Red first, against Node: the function above, the same through `filter` and `find` with the result spread, and a nested record.
2. A predicate that takes the marker from a field claims more than the model can check: refuse where the narrowed value is read for that difference, or record the assumption as for a cast. Say which, and why.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/predicate-over-a-present-undefined.test.ts packages/translate/test/predicate-over-a-present-undefined.test.ts` → exit 0, red before the fix
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A cast, which is an assumption already.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T15:03Z · obj-O1 · claimed (slice of O1)
- The way: only a read of which keys a value has can tell the two types apart, and each needs an exact value. So a name read at a type that takes the marker from a key of its declared type is not exact there. `claimed-results.ts` is not touched: no value it admits is exact. The dependency on T-P6-262 is dropped: a result such a function claims is not exact either.

### 2026-12-27T18:05Z · obj-O1-rev-401 · plan amendment (PROTOCOL §6.3)
- `touches` += `.plan/OBJECTIVES.md`: the line under O1 on a spread after `isK1(x)`, which the task adds.
