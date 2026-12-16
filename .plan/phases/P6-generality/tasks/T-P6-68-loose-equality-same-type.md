---
id: T-P6-68
title: "Loose equality between two operands of one primitive type (`r == 0` with `r: number`) lowers as strict equality"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-58]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/loose-equality-same-type*.test.ts"
  - "packages/translate/test/loose-equality-same-type*.test.ts"
  - "packages/translate/test/fixtures/loose-equality-same-type*/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-68 — Loose equality between two operands of one primitive type lowers as strict equality

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-58](T-P6-58-math-member-over-literal-union-key.md) (computed `Math` member call over a literal-union key)
> **Filed by:** T-P6-58 (wf97-impl-T-P6-58), from its Pitfall: tempo's `diffRound` ends in `return r == 0 ? 0 : r`, refused `TSL-E200` (loose equality), and lies on the D-13 §6 path (property 4: `diffDays` rounds through `diffRound`).
> **Unblocks:** [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

`a == b` and `a != b`, where the checker types both operands as one primitive type (both `number`, number literals included; both `string`; both `boolean`), lower exactly as `a === b` and `a !== b`. Every other loose equality stays `TSL-E200`.

## Why

ECMA-262 §7.2.14 IsLooselyEqual, step 1: if `Type(x)` is `Type(y)`, return `IsStrictlyEqual(x, y)`. Over one primitive type the two operators are the same function, so no coercion runs. T-P6-58 admitted `Math[method](value)` in tempo's `diffRound` (`fixtures/generality/tempo@e80e7f2/src/diffRound.ts`), whose last line `r == 0 ? 0 : r` (with `r: number`) is now its only refusal (`TSL-E200` "Loose equality is outside the verified subset: loose equality", probe in T-P6-58's handoff). `diffDays`, `diffWeeks`, `diffHours`, `diffMinutes` and `diffSeconds` all call `diffRound`; `diffDays` is in tempo's registered core (D-13 §6 property 4).

## Read first

- `packages/front/src/lower/expr.ts`: the `TSL-E200` refusal in the binary lowering and how `===` lowers (`num` equality on numbers, `eq` otherwise)
- `spec/components/008-tsl-diagnostics.md` row `TSL-E200`; T-P6-58's handoff (the `diffRound` probe)

## Deliverables

- the same-type admission of `==` / `!=` in the binary lowering, the narrowed `TSL-E200` detail, tests (front and Node-vs-Lean), the regenerated generality census

## Instructions

1. Decide on the checker types of both operands (never on spelling): admit only when both map to the same primitive TSIR type (`num`, `str`, `bool`, literal types of one of them). A union, an option, `null`/`undefined`, `bigint` against `number`, an object or an `unknown` operand stays `TSL-E200` (§7.2.14 steps 2-14 coerce).
2. Lower the admitted operator exactly as its strict counterpart (one code path, so the Lean emission is unchanged).
3. Node-vs-Lean rows over NaN (`NaN == NaN` is `false`), `-0 == 0` (`true`), ±Infinity and strings, and tempo's `diffRound` (both lines) for every rounding key.

## Acceptance criteria

- [ ] tempo's `diffRound` extracts (`ts-lean extract --project <tempo tsconfig>`, outcome `extracted`), and the Node-vs-Lean test of `packages/translate/test/loose-equality-same-type*.test.ts` exits 0
- [ ] a loose equality whose operands differ in type, or include `null`/`undefined`, stays `TSL-E200` (front test)
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- `x == null` (null or undefined) is a different construct (T-P0-37); it stays out of scope here.
- A literal-union operand (`"a" | "b"` against a string) is one primitive type (`string`), but a string enum against a string is not a TSIR primitive in every position: check the mapped types, not the checker's text.

## Out of scope

- Any coercing loose equality (mixed types, `null`, objects).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
