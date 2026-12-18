---
id: T-P6-56
title: "Optional parameter whose type includes null (`x?: T | null`): lower the null-and-undefined option that `TSL-E123` refuses today (29 tempo declarations, including every core `inputDate`)"
phase: P6
lane: front
status: in-progress
owner: wf115-impl-T-P6-56
claimed_at: 2026-12-18T21:17Z
size: M
priority: normal
depends_on: [T-P6-01b]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/default-params.ts"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/src/version.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/compare.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "lean/TsLean/Nullish.lean"
  - "lean/TsLean.lean"
  - "lean/TsLean/Value.lean"
  - "lean/TsLean/Oracle.lean"
  - "packages/front/test/null-and-undefined-option.test.ts"
  - "packages/front/test/fixtures/null-and-undefined-option/**"
  - "packages/translate/test/null-and-undefined-option.test.ts"
  - "packages/translate/test/fixtures/null-and-undefined-option/**"
  - "packages/tsir/test/null-and-undefined-option.test.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/cli/test/analyze.test.ts"
  - "packages/tsir/test/value.codec.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/tsir/test/schema.test.ts"
  - "packages/front/test/default-parameter-values.test.ts"
  - "packages/front/test/internal-error-sweep.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/null-undef.test.ts"
  - "packages/front/test/primitive-unions.test.ts"
  - "packages/translate/test/alias-lens.test.ts"
  - "packages/translate/test/call-callee-guard.test.ts"
  - "packages/translate/test/callee-option-unwrap.test.ts"
  - "packages/translate/test/emission-throw-sweep.test.ts"
  - "packages/translate/test/mixed-logical-condition.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/translate/test/mutation-emit-shapes.test.ts"
  - "packages/translate/test/mutation-emit-translation.test.ts"
  - "packages/translate/test/mutation-emit-types.test.ts"
  - "packages/translate/test/mutation-expr-s02.test.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/mutation-expr-s09.test.ts"
  - "packages/translate/test/null-undef.test.ts"
  - "packages/translate/test/primitive-unions.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/drt/test/null-and-undefined-option.test.ts"
  - "fixtures/golden/tsir/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
hub_exclusive: []
kpis: [TSL-C3, TSL-S3]
adrs: [ADR-EL-001, ADR-EL-004]
evidence: []
ccr: CCR-EL-346
---

# T-P6-56 — Optional parameter whose type includes null

> **Status:** `todo` · **Size:** M · **Lane:** front (+ tsir, translate) · **Priority:** normal
> **Depends on:** [T-P6-01b](T-P6-01b-generality-readmission.md) (tempo vendored)
> **Filed by:** D-17 (H-17 resolved, option (a) amended, owner-delegated agent panel wf_33cfb128-c40, 2026-12-15).
> **Unblocks:** [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

A value whose type holds both `null` and `undefined` (an optional parameter `x?: T | null`, and `T | null | undefined`) lowers to a TSIR form that keeps the two nils apart (`x === null` and `x === undefined` are distinguishable, truthiness and `??` are exact), so tempo's core `inputDate?: MaybeDateInput` parameters stop being refused `TSL-E123`.

## Why

D-17 (panel measurement, confirmed by grepping the plan): `TSL-E123` (null with undefined) refuses 29 tempo declarations, including every core function's `inputDate`, and no task covers it — T-P6-08 explicitly keeps `TSL-E123` refused (its instruction 1: "TSL-E123 stays for both"). Without it, no D-13 §6 tempo property extracts.

## Read first

- T-P6-08's handoff (the `typeofUnion` form and its `none === "both"` internal-error path, which this task replaces by a real form)
- spec 005 (TSIR option forms), spec 008 `TSL-E123`
- `fixtures/generality/tempo@e80e7f2/src/types.ts` (`MaybeDateInput`) and the core functions

## Acceptance criteria

- [ ] Node-vs-Lean rows over {undefined, null, a present value} for `===`/`!==` against both nils, truthiness, `??`, `?.`, and default-parameter interaction (T-P6-31) — `pnpm vitest run packages/translate/test/null-and-undefined-option.test.ts` → exit 0
- [ ] the DRT generator produces both nils for such a type
- [ ] the handoff lists tempo's 29 declarations and the code each is refused with after the change
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- `null == undefined` is true but `null === undefined` is false: never collapse the two nils into one `none`.
- A TSIR form change is versioned (spec 005 §8): bump the minor and keep older documents readable.

## Out of scope

- `Date` itself (T-P6-52); the `string | Date` union (T-P6-57).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1; now touches `packages/tsir/src/schema.ts`: a TSIR form change, §7 exception (a), solo review. Reason (judge): The two-nil option is a TSIR form change: `schema.ts`, `value.ts` and `version.ts`, with §7 exception (a) solo review. It also covers the translate option consumers (`types.ts`; `expr.ts` and `stmt.ts` for `??` and truthiness; `convert.ts`; `codec.ts` and `oracle.ts`) and `drt/arbitrary.ts`. `tsir/src/**` and `translate/src/**` are replaced by these files. It still waits for T-P0-76 on `translate/stmt.ts`, which is not a hub, and it goes before T-P6-22.
