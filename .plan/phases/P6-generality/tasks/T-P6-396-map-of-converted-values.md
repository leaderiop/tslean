---
id: T-P6-396
title: "`new Map<K, V>(entries)` and `new Map<K, V>(m)` whose values are records of another declaration than `V` are refused TSL-E205, where the same flow converts elsewhere"
phase: P6
lane: translate
status: done
owner: obj-O5
claimed_at: 2026-12-27T15:36Z
size: S
priority: normal
depends_on: [T-P6-277]
human_gate: null
touches:
  - "packages/front/test/lower-panic.test.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/translate/src/facade.ts"
  - "packages/front/test/map-of-converted-values.test.ts"
  - "packages/translate/test/map-of-converted-values.test.ts"
  - "packages/translate/test/fixtures/map-of-converted-values/**"
  - "fixtures/README.md"
  - "packages/tsir/src/builtins/flow-facts.ts"
  - "packages/tsir/test/builtins-flow-facts.test.ts"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "vitest.config.ts"
  - "packages/translate/test/recorded/**"
  - "packages/tsir/src/builtins/es/collections.ts"
  - "packages/tsir/test/mutation-forms.test.ts"
  - "packages/front/test/collection-constructors.test.ts"
  - "packages/translate/test/fixtures/collection-constructors/refusals.ts"
  - "spec/components/015-jscollections-semantics.md"
kpis: [TSL-C3]
adrs: []
evidence: ["commit 202c8d002"]
ccr: CCR-EL-446
---

# T-P6-396 — a map built from values of another record

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf196-impl-T-P6-277, from a probe. Loud: a located refusal.

## Goal
The argument of `new Map` is converted to the entry type of the map it builds, as an argument of `concat` or an assigned list is.

## Why
```ts
interface A { readonly n?: number; readonly z: number }
interface B { readonly n?: number; readonly z: number }
export function named(as: readonly (readonly [string, A])[]): number { return new Map<string, B>(as).size }                          // TSL-E205, before T-P6-277 too
type E = { readonly n?: number }
type O = { readonly n?: number | undefined }
export function inline(es: readonly (readonly [string, E])[]): number { return new Map<string, O>(es).size }                        // TSL-E205 since T-P6-277
```
Measured. The forms `Map.new:entries` and `Map.new:copy` ask for one type (`sameType`), because their emission converts no value. Assigning the list to `readonly (readonly [string, O])[]` first is accepted and converts it. T-P6-277 makes `E` and `O` two records, so the second program, accepted before it, joined the first.

## Read first
- `packages/tsir/src/builtins/forms.ts`: `entriesOf`, `mapConstructorRejection`, `"Map.new:copy"`
- `packages/translate/src/facade.ts`: `"Map.new:entries"`; `packages/tsir/src/builtins/flow-facts.ts`: how a library argument states the type its place has

## Instructions
1. Red first, against Node: both forms, with entries in a list and in a map, a wider record, a variant into its union, and a value with a nil.
2. One rule: the argument lands at the entry type of the constructed map, so the exactness check sees the flow and the translator converts it. A flow with no conversion stays refused.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/map-of-converted-values.test.ts packages/translate/test/map-of-converted-values.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (PROTOCOL §9.2)

## Out of scope
- `new Set` over records: refused for the identity of its elements (TSL-E304).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T15:46Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the tests of the forms and EL-COMP-015 state the rule that changes.

### 2026-12-27T17:35Z · obj-O5 · handoff (claimed → review)
- In the entry of T-P6-386: one branch, one handoff.

### 2026-12-27T20:05Z · obj-O1-rev-401 · plan amendment (PROTOCOL §6.3)
- `touches`: the test of `new Map<string, Len>(m)` with a map of lists, refused `TSL-E305` where its values land and no longer `TSL-E205`.

### 2026-12-28T01:08Z · obj-O1-rev-401 · review → done
- **review: approved**, obj-O5-rev-386 (with T-P6-386), in the entry above. It lands with the first train of O1, whose commits I replayed on T-P6-451 (`git range-diff`: nothing lost). The evidence names the commits of the branch.
- Green on the train: typecheck, 53 goldens and 158 corpus files identical, the digest of the corpus unchanged, `tests/drt-mutation-post-state.test.ts`, `unsound-programs`, `false-theorems`. The gate follows.
