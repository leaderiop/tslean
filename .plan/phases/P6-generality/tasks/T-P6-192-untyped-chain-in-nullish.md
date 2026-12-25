---
id: T-P6-192
title: "`(o?.n ?? 0) || i` at a union, and `o?.a ?? p?.a ?? d`, are emitted and rejected by Lean"
phase: P6
lane: translate
status: in-progress
owner: wf167-impl-T-P6-192
claimed_at: 2026-12-25T06:40Z
size: S
priority: normal
depends_on: [T-P6-187]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/untyped-chain-in-nullish.test.ts"
  - "packages/translate/test/fixtures/untyped-chain-in-nullish/**"
  - "packages/translate/test/nested-option.test.ts"
  - "packages/translate/test/union-logical-if-decidable.test.ts"
  - "packages/translate/test/union-value-binding-type.test.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-192 — an optional chain under `??` that Lean cannot type

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf163-rev-T-P6-187`.

## Goal
Each function below elaborates.

## Why
Each is emitted, and the real compiler rejects it, on main and on T-P6-187's branch. Loud, never a wrong value:

```ts
type Text = string | number | boolean
interface O { readonly a: string; readonly n: number; readonly t: Text }
// The left operand's own test is a bare `match or_l_N with …`: a `Bool` where the `if` asks for a `Prop`.
export function left(o: O | null, i: Text): number { if ((o?.n ?? 0) || i) return 1; return 0 }
export function leftValue(o: O | null, i: Text): Text { return (o?.n ?? 0) || i }
// "Invalid field notation: Type of o": the chain of the second operand, whatever reads the value.
export function nested(o: O | null, p: O | null): string { return o?.a ?? p?.a ?? "" }
export function nestedHead(o: string | null, p: O | null): string { return o ?? p?.a ?? "" }
export function nestedLength(o: O | null, p: O | null): number { return (o?.a ?? p?.a ?? "").length }
export function nestedNumber(o: O | null, p: O | null): number { if (o?.n ?? p?.n ?? 0) return 1; return 0 }
export function nestedUnion(o: O | null, p: O | null, i: Text): number { if (o?.t ?? p?.t ?? i) return 1; return 0 }
```

Two places, one cause: the chain is `_root_.Option.map (fun o => o.a) o`, whose binder has no type, so Lean postpones its body.
- `landedTest` builds its own bare `match` over the union for a left operand that landed in it. T-P6-187 applied the `match` of `truthiness` only.
- `a ?? b` with an optional `b` is `match a with | some x => some x | none => b` inside `TsLean.Logic.nullish`, and nothing gives `b` its type before its field is looked up.

`(o?.a ?? "") || i`, `!o?.a || i` and `o?.a ?? p?.a` with no default elaborate.

## Read first
- `truthiness`, `optionTest` and `landedTest` in `packages/translate/src/expr.ts` (T-P6-182, T-P6-187), and there the emission of a `??` with an optional right operand
- T-P6-187's handoff: a typed binder on the chain itself changes the corpus file `InlineObjectParam.lean`, and then D-22 asks for a complete DRT mutation run

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/untyped-chain-in-nullish.test.ts` → exit 0, against the real Lean compiler: each function above elaborates and gives Node's values for a present, a falsy and an absent operand
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` and `scripts/gen-loop-examples.mjs --check` → exit 0 (a changed output is added to `touches` first)
- [ ] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- An `||` / `&&` with a `T | null | undefined` operand (T-P6-184).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
