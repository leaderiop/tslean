---
id: T-P6-56
title: "Optional parameter whose type includes null (`x?: T | null`): lower the null-and-undefined option that `TSL-E123` refuses today (29 tempo declarations, including every core `inputDate`)"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-01b]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/tsir/src/**"
  - "packages/translate/src/**"
  - "packages/drt/src/arbitrary.ts"
  - "packages/front/test/null-and-undefined-option.test.ts"
  - "packages/front/test/fixtures/null-and-undefined-option/**"
  - "packages/translate/test/null-and-undefined-option.test.ts"
  - "packages/translate/test/fixtures/null-and-undefined-option/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3, TSL-S3]
adrs: [ADR-EL-001, ADR-EL-004]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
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
