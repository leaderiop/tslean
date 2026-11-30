---
id: T-FLOW-35
title: "An empty array literal under an optional or nullable contextual type (`const xs: number[] | undefined = []`) is typed by the non-nullish constituent and lands through the one conversion point as `some …`, like `= [n]`"
phase: FLOW
lane: front
status: in-progress
owner: wf16-impl-T-FLOW-35
claimed_at: 2026-11-30T22:09:21Z
size: S
priority: normal
depends_on: [T-BLT-35]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/test/empty-array-local.test.ts"
  - "packages/translate/test/fixtures/empty-array-local/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.29]
fulfils: []
relates: [T-BLT-35, T-FLOW-05, T-FLOW-07]
---

# T-FLOW-35 — An empty array literal into an optional or nullable slot

> **Filed 2026-11-30 under PROTOCOL §6 step 5** by the plan-hygiene agent (`[wf14-hygiene]`), from the T-BLT-35 review (merged 6cf9c2b1; reviewer `wf12-rev-T-BLT-35`, handoff "Observation (pre-existing, not a regression, not blocking) … worth filing as its own C03/FLOW finding"). Filed under FLOW, not BLT: the defect is that the value never reaches the one conversion point (D-02 Decision 8c) as a value of a different type, not a built-in row. Confirmed by reading `main` @ 4ce9cf56 (read only, no product code run). **Checked first:** `rg -n "number\[\] \| undefined = \[\]|empty (array )?literal.*(optional|nullable|Option)" .tasks/epics .plan/phases` finds only T-BLT-35's handoff observation, nothing open.

## Goal
`const xs: number[] | undefined = []` and `const xs: number[] | null = []` translate to Lean that elaborates and agrees with Node: the empty literal is typed `List JsNum` (the non-nullish constituent of its contextual type) and wrapped `some …` at its flow site, exactly as the non-empty `= [n]` is today. When the non-nullish part of the contextual type does not give one list type, the literal is refused loudly and located (`TSL-E116`, the refusal `[]` already gets with no usable context), never typed by a silent pick.

## Why
- Minimal repro (pre-existing on `main` before and after T-BLT-35):

  ```ts
  export function optEmpty(n: number): number {
    const xs: number[] | undefined = []
    return xs === undefined ? -1 : n + xs.length
  }
  ```

  The T-BLT-35 reviewer ran it through the real compiler: on `main` before T-BLT-35 Lean reported `List.isNone` missing; after T-BLT-35 (6cf9c2b1) it reports `Type mismatch` on the ascription `(TsLean.List.ofArray [] : (Option (List TsLean.JsNum)))`. The `| null` form fails the same way. `const xs: number[] | undefined = [n]` elaborates (`some …`). Loud, never a silent wrong value: `0 refused` and a Lean error.
- Mechanism (read on `main` @ 4ce9cf56): `packages/front/src/lower/expr.ts#lowerArrayLiteral` (≈ lines 1676–1680; the reviewer's "~1057, `common ?? contextualType`" points at the same shape in `lowerConditional`, ≈ line 1063). The checker types `[]` as `never[]`, which has no TSIR type, so the literal takes `contextualType(ctx, node)` — the WHOLE mapped contextual type, here `{ k: "option", some: List JsNum }`. The literal's TSIR type then equals the slot type, `packages/translate/src/convert.ts#plan` returns `"identity"` (`typeKey(src) === typeKey(dst)`), no `some` is emitted, and the T-BLT-35 ascription (`packages/translate/src/expr.ts`, array literal case: the literal's own type) states a list literal at an `Option` type. A non-empty `[n]` is typed `number[]` by the checker, so it lands as `List JsNum` into `Option (List JsNum)` and `plan` emits `(some …)`.
- The same shape reaches a conditional arm: `const ys: number[] | undefined = c ? [] : [n]` (the `[]` arm gets the option contextual type, the `[n]` arm the list type).

## Findings addressed
- C01.29: closed.

## Decision
- D-02 (flow positions; Decision 8c, one conversion point): a value is typed by what it IS and converted at its flow site, never pre-typed at the slot. The empty literal's type is the contextual type with the nullish constituents stripped (`option` unwrapped, repeatedly for `number[] | null | undefined`); the existing declaration/return/argument/field flow site then converts it, so no second conversion is written (the T-FLOW-07 `conversion-point-guard.test.ts` stays unchanged and green).
- If the stripped contextual type is not a list (or does not map), keep the existing located `TSL-E116` refusal at the literal; never choose a constituent.

## Read first
- `packages/front/src/lower/expr.ts`: `lowerArrayLiteral` (the `never[]` comment and `contextualType` fallback), `contextualType`, and `lowerConditional` (the `common … : contextualType(ctx, node)` fallback).
- `packages/translate/src/convert.ts#plan` (the `dst.k === "option"` arm) and the array-literal case of `packages/translate/src/expr.ts` (T-BLT-35's ascription) — read only.
- `packages/translate/test/empty-array-local.test.ts` and its fixture (T-BLT-35), extended here.
- T-BLT-35's review handoff (the observation and the probe sites it listed).

## Deliverables
1. `lowerArrayLiteral`: an empty literal (or any literal the checker types without a TSIR type) under an `option` contextual type takes the `some` constituent (through nested options); unchanged otherwise.
2. `lowerConditional` checked for the same shape (`c ? [] : [n]` into an optional slot): fixed by deliverable 1 or by the same stripping, with a row.
3. Rows in `packages/translate/test/fixtures/empty-array-local/input.ts` + `empty-array-local.test.ts` (no new spawning test file, so `vitest.config.ts` is untouched): `| undefined` local, `| null` local, the conditional arm, an optional return type (`(): number[] | undefined => []`), an optional parameter argument (`f([])` with `xs?: number[]`), and an optional record field (`{ xs: [] }` with `xs?: number[]`; the T-BLT-35 reviewer saw it elaborate: kept as a regression guard).

## Instructions
1. Red first: add the rows with the front unchanged; record the failing Lean error (`Type mismatch` / `List.isNone`) in the handoff.
2. Fix the front; run `pnpm exec vitest run packages/front packages/translate`, the five `gen-*.mjs --check` generators and DRT `pr`.

## Tests replaced (deleted / moved)
- **New at the interface:** the optional/nullable rows above (text pins + Node-vs-Lean `#guard` rows through `lean()`).
- **Deleted:** none.
- **Kept unchanged (regression guards):** T-BLT-35's existing rows, `conversion-point-guard.test.ts`, the TSIR goldens and the corpus (byte-identical unless a `[]` into an optional slot exists there; then R1/R3 apply).

## Acceptance criteria
- [ ] Red first: with `packages/front/src/lower/expr.ts` as on `main`, the new rows of `pnpm exec vitest run packages/translate/test/empty-array-local.test.ts` fail (the Lean error recorded in the handoff); with the fix they pass.
- [ ] Real-Lean elaboration: the `| undefined`, `| null` and conditional-arm rows type-check through `lean()` (status 0, no error) and their `#guard`s evaluate to what Node computes for the same fixture; the text pin shows `(some (TsLean.List.ofArray [] : (List TsLean.JsNum)))` (or the equivalent `some` at the flow site), never an `Option`-typed list literal.
- [ ] An ambiguous context (e.g. `const xs: number[] | string[] | undefined = []`, if the mapper does not already refuse the union) is refused located `TSL-E116` at the literal, pinned by a row; never silently typed.
- [ ] Mutation: the stripping removed → the new rows fail; stripping applied to a non-empty literal's checker type as well → no change (a row shows `[n]` keeps `some`).
- [ ] `packages/translate/test/conversion-point-guard.test.ts` unchanged and green; the five `gen-*.mjs --check` generators exit 0 (or the corpus/digest change is justified under R1/R3, with a touches amendment); DRT `pr` 0 divergences.
- [ ] `pnpm check` exits 0 (baseline-only per the known list)
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- `undefined` vs `null`: both nullish constituents are stripped; the slot's own `none` kind is the conversion's business, not the literal's.
- Do not strip for a non-option contextual type that is itself a union of arrays: that stays the `TSL-E116` refusal.
- The translator is not changed: `plan` already converts `List T` into `Option (List T)`. If a fix seems to need a second `some` in the translator, stop (§10): that is a second conversion point.

## Out of scope
- Empty object literals `{}` under an optional record context (a different lowering path); file separately if found.
- Element-type inference for `[]` with no contextual type at all (stays `TSL-E116`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
