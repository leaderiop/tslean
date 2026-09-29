---
id: T-P0-35
title: "Strict equality with an optional operand: NaN (number | undefined) and the remaining structural-equality audit"
phase: P0
lane: front
status: review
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

- [x] `numOptOpt (some .nan) (some .nan)` is `false`, `numOptNe` is `true`, `numOptNum (some .nan) .nan` is `false` (Lean `#guard`, expected values also checked under Node)
- [x] the audit of the other `eq` paths is recorded in the handoff entry (each path: covered, fixed or refused)
- [x] `lake build TsLeanCorpus TsLeanProofs`, `node scripts/check-lean-axioms.mjs TsLeanCorpus`, `pnpm check` exit 0

## Pitfalls

- Do not change the plain-number path (`num` relation) or any merged generated signature without regenerating and re-proving.
- `undefined` comparisons (the corpus case) must keep their `isNone` lowering.

## Out of scope

- The `Map`/`Set` key half of R-Identity (TSL-E304, T-P3-08).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · created (finding of the T-P0-30 review)
- Evidence: Lean `#eval` of the emitted `numOptOpt`/`arrOptOpt` (scratch fixture); front fix and tests in `packages/front/src/ownership/identity.ts`, `packages/front/test/ownership-identity.test.ts`, `packages/front/test/identity-wiring.test.ts`.

### 2026-09-29 · omp-front-34 · claimed → review
- Did (branch `tsl/T-P0-35-strict-equality-option-operands`, base `main` 2dc21af, code commit 0039564):
  1. translator (`packages/translate/src/expr.ts`): an `eq` node with a NUMBER payload on an `option` side (option/option, option/number, number/option, number literal included; `!==` negated) emits `match a, b with | some x, some y => TsLean.JsNum.strictEq x y | none, none => pure true | _, _ => pure false` (a plain-number side is lifted with `some`). `strictEq` (not the pure `strictNum`) so two erased `frac` payloads fail `nonIntegral` instead of comparing equal. The `x === undefined` path keeps `isNone`; the plain `num` relation is untouched.
  2. `switch` lowering builds `eq` nodes per label; its chain now carries the bindings of a test (nested `else` when a later arm binds); byte-identical when no test binds (corpus unchanged).
  3. front (`lower/stmt.ts`, added to touches): a FRACTIONAL number switch label is TSL-E235. Found by the audit: label `case 0.5` lowered to `x == JsNum.frac`, structurally true for every fractional scrutinee (silent wrong meaning, latent, not in the corpus).
- Acceptance / evidence:
  - real-Lean `#guard`s (`packages/translate/test/option-eq.test.ts`, 47 guards; expected values generated by running the fixture under Node): `numOptOpt (some NaN) (some NaN)` false, `numOptNe` true, `numOptNum (some NaN) NaN` false, `numNumOpt`, `numOptNumNe`, `numOptLit`, none/none, present/absent, narrowed local, switch on `number | undefined` (label found, grouped labels, NaN and undefined hit default), `?:` and `&&` consumers; strings/booleans keep `==`; control guard fails. Failing first: with `packages/translate/src` stashed 3/3 fail (guard errors at the NaN rows); front `switch-labels.test.ts` fails without the front change.
  - audit (`packages/translate/test/eq-audit.test.ts`, 48 tests over the 48 TSIR goldens, 116 `eq` nodes): every node has an undefined/null side or two reflexive-`==` operands (str, bool, bigint, non-number literal, string enum, option of those); type pairs found: option/undef 30, str/lit 40, str/str 15, str/undef 2, ref(enum)/lit 14, bool/lit 13, ref/ref 2. No number operand reaches a plain `==`.
  - audit of the other paths: `===`/`!==` (fixed for optional numbers, guarded by the audit test); `switch` labels (fixed: strictEq through `eq`, fractional labels refused); `includes`/`indexOf` rows (number elements only, `sameValueZeroNum`/`strictNum`, T-P0-30; other element types are the opaque external; `strictNum` says `frac == frac` true: residual, same erased-value hazard, it lives in lean/TsLean which this task does not touch); `Map`/`Set` keys (`JsKey`, out of scope: TSL-E304, T-P3-08); numeric enums / aliases of number (enums map to string members only, aliases are transparent so a `ref` never denotes a number); string/boolean/bigint options: reflexive, fine.
  - `gen-tsir-goldens` and `gen-corpus-lean` regenerate with NO diff; `--check` twice each byte-identical (48 goldens / 97 corpus files). Names the merged proofs mention: none changed.
  - per-module `lake build TsLeanCorpus.Apps.<M>` 47/47; `lake build TsLeanCorpus TsLeanProofs` ok (100 jobs); `check-lean-axioms TsLeanCorpus` 50 files / 1788 declarations clean; `check-plan` ok.
  - `pnpm check` exit 0 (`scratchpad/check-omp-front-35-1.log`; 114 files, 896 tests; load 16-20, no timeout failure).
- Census: no declaration changes status (function/constant/type counts identical, 92 + 6 extracted, 96 front-end refusals, 0 translator refusals).
- Deviations: touched `packages/front/src/lower/stmt.ts` and `packages/translate/src/stmt.ts` (added to touches; no in-flight task touches them); no spec change, hence no CCR (the E235 refusal narrows an existing "unsupported switch" code; if a reviewer wants it normative, add a line to spec 008).
- Residuals: `TsLean.Array.strictNum`/`sameValueZeroNum` treat `frac == frac` as equal (P1 lane); the `-1` (prefix-minus) switch label is refused as a non-literal (pre-existing); a comparison of an option against a non-constant `undefined`-typed value would still emit `==` between different Lean types (loud, T-P0-36).
