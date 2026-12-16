---
id: T-P0-77
title: "`k in v` over the `unknown` carrier is an inspection (`TsLean.Unknown.hasProperty`), not TSL-E201"
phase: P0
lane: front
status: claimed
owner: wf88-impl-T-P0-77
claimed_at: 2026-12-16T02:37Z
size: M
priority: normal
depends_on: [T-P0-45, T-P0-79, T-P0-46, T-P0-76]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/object.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/translate/src/facade.ts"
  - "packages/front/test/unknown-inspection.test.ts"
  - "packages/front/test/fixtures/unknown-inspection/**"
  - "packages/translate/test/unknown-inspection.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/generality/**"
  - ".reports/tsl/drt/pr.json"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005, ADR-EL-001]
evidence: []
ccr: CCR-EL-319
---

# T-P0-77 — `in` over the `unknown` carrier

> **Status:** `todo` · **Size:** M · **Lane:** front (+ translate) · **Priority:** normal
> **Found by:** wf46-impl-T-P0-45 (2026-12-11), T-P0-45 deviation (2), filed on the reviewer's finding F5 (wf46-rev-T-P0-45).

## Goal

T-P0-45 built the model of `k in v` over the carrier (`TsLean.Unknown.hasProperty`, own keys plus the `Object.prototype` keys, `none` where the carrier erased the answer: an array, an `other` object) and checked it against Node (`packages/drt/test/unknown-carrier.test.ts`), but the front end still refuses `in` with TSL-E201 (`refused.ts#hasA`). The H-14 plan amendment lists `in` among the narrowings T-P0-45 owns. Lower `"k" in v` where `v` is an `unknown` value narrowed to a non-null object (the checker's narrowing, as for `Object.hasOwn`) to `hasProperty`, with a model failure on `none`, and narrow `v` in the true branch the way the checker does (`v` keeps the carrier type). Every other `in` stays TSL-E201.

## Read first

- T-P0-45's handoff (deviation 2), `lean/TsLean/Value.lean` (`hasProperty`, `objectPrototypeKeys`), `packages/front/src/lower/unknown-uses.ts`, `packages/front/test/fixtures/unknown-inspection/refused.ts#hasA`.

## Acceptance criteria

- [ ] `refused.ts#hasA` moves to the accepted rows; an `in` whose right operand is not a narrowed `unknown` object stays TSL-E201 (negative test)
- [ ] a translate test runs the function in Node and checks the emitted Lean by `#guard` over every carrier constructor, a `Date` and a class instance included (model failure allowed only where `hasProperty` is `none`)
- [ ] spec rows (008, 016) and one CCR-EL row
- [ ] regenerated TSIR goldens → Lean corpus → digest (R3), censuses and DRT pin when a corpus declaration moves
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1; `depends_on` += T-P0-46, T-P0-76 (shares `unknown-uses.ts` and the front `unknown-inspection` tests with T-P0-46, and the translate `unknown-inspection.test.ts` with T-P0-76). Reason (judge): Follows T-P0-45's `Object.hasOwn:unknown` pattern. The `in` refusal is in `front/lower/expr.ts`, admission is in `unknown-uses.ts`, the form goes in `forms.ts` with its row in `es/object.ts`, and a facade row calls `TsLean.Unknown.hasProperty`. The globs `front/src/lower/**`, `translate/src/**` and `tsir/src/**` are dropped. Add `depends_on` T-P0-46 and T-P0-76: it shares `unknown-uses.ts` and the front `unknown-inspection` tests with T-P0-46 (hidden on main until the migration), and the translate `unknown-inspection.test.ts` with T-P0-76.
