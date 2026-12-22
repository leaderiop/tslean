---
id: T-P6-57
title: "`string | Date` union discriminated by `instanceof Date` / `typeof`, relying on realm.7 (`TSL-E103`, about 24 tempo declarations)"
phase: P6
lane: front
status: in-progress
owner: wf128-impl-T-P6-57
claimed_at: 2026-12-22T16:52Z
size: M
priority: normal
depends_on: [T-P6-52]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/src/extract.ts"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/value.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/typeof-unions.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/front/test/string-or-date-union.test.ts"
  - "packages/front/test/fixtures/string-or-date-union/**"
  - "packages/translate/test/string-or-date-union.test.ts"
  - "packages/translate/test/fixtures/string-or-date-union/**"
  - "packages/tsir/test/string-or-date-union.test.ts"
  - "packages/tsir/test/string-or-array-unions.test.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "fixtures/golden/tsir/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
  - "packages/cli/test/string-or-date-union.test.ts"
  - "packages/front/test/alias-chains.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
hub_exclusive: []
kpis: [TSL-C3, TSL-S3]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-360
---

# T-P6-57 — `string | Date` union discriminated by `instanceof Date` / `typeof`

> **Status:** `todo` · **Size:** M · **Lane:** front (+ tsir, translate) · **Priority:** normal
> **Depends on:** [T-P6-52](T-P6-52-date-objects-realm-7.md) (the `Date` cell and realm.7)
> **Filed by:** D-17 (H-17 resolved, option (a) amended, owner-delegated agent panel wf_33cfb128-c40, 2026-12-15).
> **Unblocks:** [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

tempo's `DateInput = Date | string` lowers to a two-constructor union; `x instanceof Date` and `typeof x === "string"` narrow it. `instanceof Date` on such a value is decided by realm.7 (a value typed `Date` has %Date.prototype% on its chain), and each such test names its located `a:realm.7.<name>.<n>`.

## Why

D-17: `TSL-E103` refuses about 24 tempo declarations over `string | Date`, including `date()` on every core path, and no task covers it.

## Read first

- D-17; spec 007 §10 realm.7 (T-P6-52's text)
- T-P6-08 (`typeofUnion`: unions of primitive kinds), T-P6-14 (literal tag unions)
- `fixtures/generality/tempo@e80e7f2/src/date.ts`, `types.ts`

## Acceptance criteria

- [ ] Node-vs-Lean rows over a string, a valid Date and an invalid Date for `instanceof Date`, `typeof`, and narrowing in both branches — `pnpm vitest run packages/translate/test/string-or-date-union.test.ts` → exit 0
- [ ] `instanceof` on a type that is not `Date` by origin, or on a union holding a record, stays refused with its code
- [ ] the located `a:realm.7.<name>.<n>` appears for each `instanceof Date` test in `report.json`
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A cross-realm Date (`vm.runInNewContext('new Date(0)')`) makes `instanceof Date` false in Node: it is an input realm.7 excludes; it must be listed in T-P6-54's canaries, not modelled.

## Out of scope

- `null` in the union (T-P6-56).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
