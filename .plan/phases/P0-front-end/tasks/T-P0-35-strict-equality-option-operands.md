---
id: T-P0-35
title: "Strict equality with an optional operand: NaN (number | undefined) and the remaining structural-equality audit"
phase: P0
lane: front
status: in-progress
owner: omp-front-34
claimed_at: 2026-09-29T13:04Z
size: S
priority: critical-path
depends_on: [T-P0-30]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/ownership/identity.ts"
  - "packages/front/test/**"
  - "packages/translate/test/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-35 — Strict equality with an optional operand: NaN (number | undefined) and the remaining structural-equality audit

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** critical-path
> **Depends on:** T-P0-30

## Goal

Make strict equality (`===`/`!==`) faithful when an operand is an `option`: (1) the identity check for option operands (reviewer-fixed for the front-end in T-P0-30, remaining work below) and (2) the NaN behaviour of `number | undefined` operands, which currently lowers to Lean `==` on `Option JsNum`.

## Why (probed 2026-09-29 by the T-P0-30 reviewer): SILENT WRONG MEANING, latent (no corpus function is affected)

`export const numOptOpt = (a: number | undefined, b: number | undefined): boolean => a === b` extracts and emits `return (a == b)` over `Option JsNum`. `JsNum` equality is structural (`JsNum.nan == JsNum.nan` is `true`), so `#eval numOptOpt (some .nan) (some .nan)` is `true`, JS `NaN === NaN` is `false`; `!==` flips the same way; `a === b` with `a: number | undefined`, `b: number` too. When both operands are plain `number` the lowering emits the `num` relation (`JsNum.strictEq`) and is correct. Corpus scan of the 48 TSIR goldens: every strict `eq` with an option operand compares it against `undefined`, so no merged declaration is affected today.

The identity half (T-P0-30 reviewer fix): `Role | undefined === Role` and `ReadonlyArray<number> | undefined` pairs were accepted as "nullness" and lowered to structural `==`; the front-end now refuses them (TSL-E303). Still to do here: audit every other `eq` lowering path (`switch` cases, `includes`/`indexOf` rows over non-number elements, `Map`/`Set` keys) for the same structural-equality-on-JS-identity pattern and file or fix each.

## Deliverables

- translator: a strict-equality emission for an `option<num>` operand pair that follows `JsNum.strictEq` when both are present (`none`/`none` true, mixed false), never `==` on `Option JsNum`; the same for `option` of any type whose `==` differs from JS `===` (records have no `BEq`, so they are refused earlier).
- tests: real-Lean `#guard` with NaN for `===` and `!==` (present/present, present/absent, both absent), and an audit test that every `eq` node emitted in the corpus has operands whose Lean `==` agrees with `===`.

## Acceptance criteria

- [ ] `numOptOpt (some .nan) (some .nan)` is `false`, `numOptNe` is `true`, `numOptNum (some .nan) .nan` is `false` (Lean `#guard`, expected values also checked under Node)
- [ ] the audit of the other `eq` paths is recorded in the handoff entry (each path: covered, fixed or refused)
- [ ] `lake build TsLeanCorpus TsLeanProofs`, `node scripts/check-lean-axioms.mjs TsLeanCorpus`, `pnpm check` exit 0

## Pitfalls

- Do not change the plain-number path (`num` relation) or any merged generated signature without regenerating and re-proving.
- `undefined` comparisons (the corpus case) must keep their `isNone` lowering.

## Out of scope

- The `Map`/`Set` key half of R-Identity (TSL-E304, T-P3-08).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · created (finding of the T-P0-30 review)
- Evidence: Lean `#eval` of the emitted `numOptOpt`/`arrOptOpt` (scratch fixture); front fix and tests in `packages/front/src/ownership/identity.ts`, `packages/front/test/ownership-identity.test.ts`, `packages/front/test/identity-wiring.test.ts`.
