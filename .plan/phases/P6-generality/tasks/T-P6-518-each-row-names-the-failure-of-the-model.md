---
id: T-P6-518
title: "Each test row that expects a failure of the model names which one"
phase: P6
lane: translate
status: claimed
owner: obj-O1-rev-401
claimed_at: 2026-12-28T16:01Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/nested-option.test.ts"
  - "packages/translate/test/nilable-externals.test.ts"
  - "packages/translate/test/optional-chain-calls.test.ts"
  - "packages/translate/test/optional-element-both-nils.test.ts"
  - "packages/translate/test/unknown-constructor-match.test.ts"
  - "packages/translate/test/unknown-inspection.test.ts"
  - "packages/translate/test/cast-option-unwrap.test.ts"
  - "packages/translate/test/flag-dependent-types.test.ts"
  - "packages/translate/test/index-of-a-literal-text.test.ts"
  - "packages/translate/test/index-semantics.test.ts"
  - "packages/translate/test/literal-union-keyed-record-access.test.ts"
  - "packages/translate/test/many-conditional-spreads.test.ts"
  - "packages/translate/test/math-computed-member.test.ts"
  - "packages/translate/test/narrowed-nilable-variant.test.ts"
  - "packages/translate/test/nilable-chain-calls.test.ts"
  - "packages/translate/test/nilable-local-writes.test.ts"
  - "packages/translate/test/nullish-non-option-left.test.ts"
  - "packages/translate/test/primitive-unions.test.ts"
  - "packages/translate/test/truthiness.test.ts"
  - "packages/translate/test/unknown-element-names.test.ts"
  - "packages/translate/test/unknown-field-by-union-key.test.ts"
  - "packages/translate/test/untagged-presence-test.test.ts"
  - "packages/translate/test/variant-cast.test.ts"
  - "packages/drt/test/unknown-carrier.test.ts"
  - "packages/translate/test/nonnull-in-chain-values.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-518 — Each row names the failure of the model

> **Filed 2026-12-28T14:20Z under PROTOCOL §16** by obj-O2, on the coordinator's order, a slice of O2, from the review of T-P6-503.

## Goal
A row that expects the model to stop says with which failure: `unsupported`, `nonIntegral`, `unsafeNumber` or `signOfZero`. A row where Lean gives Node's value takes no failure at all.

## Why
`some (.error (.model _)) => true` and `ENDS.modelFails()` without a name take any failure. Such a row stays green when Lean stops for another reason than the one it was written for, or where it need not stop.

## Read first
- `packages/translate/test/support/value-printer.ts`: `ENDS.modelFails(reason)`
- `packages/translate/test/value-printer-guard.test.ts`

## Instructions
1. The seven files whose rows take any failure by a mark or by a fraction among the arguments. The reviewer of T-P6-503 (a6d5d3ccf06a634c7) asked Lean how each row ends:
   - `flow-conversions` (12 rows), `nilable-externals` (4), `optional-element-both-nils` (1): `unsupported`.
   - `unknown-inspection` (122): `unsupported`, and none gives a value. `orModelFailure` can become "fails with unsupported", without the `.ok` arm.
   - `nested-option` (26): `nullishLazy` and `filterOrder` `nonIntegral` (23), `filterLie` `unsupported` (3).
   - `optional-chain-calls` (14): `unsupported` for `guarded`, `argIdx`, `bang` and `lenOf`, `nonIntegral` for the other ten.
   - `unknown-constructor-match` (31): 30 give Node's value and need no failure arm. Only `numPlus(0.5)` fails, `nonIntegral`.
2. The 20 other files of `touches` that write `ENDS.modelFails()` without a name. Nobody has asked Lean about their rows yet.
3. The guard refuses `ENDS.modelFails()` and `.model _` without a name; `value-printer.test.ts` is about the pattern itself and stays.
   **Second pass**, by an amendment of `touches` when the holder is on main: `flow-conversions` and `value-printer-guard` (T-P6-503), `element-of-narrowed-unknown` (T-P6-498), `nonnull-in-chain-values` (T-P6-410, T-P6-435), `recursive-function-given-to-another` (T-P6-484, T-P6-350/351/353, T-P6-410, T-P6-435). `depends_on` is empty because only the second pass needs T-P6-503. `packages/drt/test/unknown-carrier.test.ts` was added at the claim: it takes any failure of the model in two places.
4. A row that ends otherwise than its comment says is a finding, named with its program.

## Acceptance criteria
- [ ] The guard is red for a planted row that takes any failure of the model, and no file is excepted but `value-printer.test.ts`
- [ ] Each changed file → exit 0 in the real Lean
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
