---
id: T-P6-244
title: "A field that a type predicate claims of a union of literals, a `Date` or a `Set` is emitted as Lean's own projection: `x.toBool` is `TsLean.JsString.toBool`"
phase: P6
lane: translate
status: claimed
owner: wf183-impl-T-P6-244
claimed_at: 2026-12-25T21:50:46Z
size: S
priority: critical-path
depends_on: [T-P6-223]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/field-added-by-predicate.test.ts"
  - "packages/translate/test/fixtures/field-added-by-predicate/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-244 — a claimed field of a value that is no record

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf180-impl-T-P6-206, from a probe of finding F5 of T-P6-206. Older than that task: `main` at 109c58265 emits the same text.

## Goal
A read of a field that only a type predicate or an intersection claims is refused, whatever the kind of the value it is claimed of.

## Why
```ts
type Lit = "a" | "b"
const isL = (x: Lit): x is Lit & { readonly toBool: boolean } => x === "a"
export function lit(x: Lit): boolean { return isL(x) ? x.toBool : false }
```

is emitted as `if isL_5 then x.toBool else false`. `Lit` is an `abbrev` of `TsLean.JsString`, so Lean elaborates `x.toBool` as `TsLean.JsString.toBool`, which is `true` for `"a"`. In Node the value is a string without that member: a silent wrong meaning.

T-P6-223 refuses this for the kinds `str`, `num`, `bool`, `bigint`, `lit` and `array` (`expr.ts`, "A string, a number, a boolean or an array that a type predicate claims has a field"). That is a list of kinds, and a union of literals is a `ref` to an enum declaration. `x.z` on a `Date` and on a `ReadonlySet<string>` escapes the list too; there Lean rejects the module (`Invalid field`), so those are loud.

## Read first
- `packages/translate/src/expr.ts`, the case `field`: the tests on the receiver, in order
- `packages/front/src/lower/expr.ts`, `ownsMember` (T-P6-206): the same question, answered from the checker's type

## Instructions
1. Red first: a union of literals, an enum, a `Date`, a `Set`, each alone, through `?.`, and with a claimed name that the Lean type has (`toBool`) and one it has not.
2. Turn the rule round: a projection is emitted only for a receiver whose Lean type is a structure that declares the field, or for a property the model gives the type (`length`, `size`). Every other read is refused `TSL-E500`. Do not add kinds to the list.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/field-added-by-predicate.test.ts` → exit 0, the new rows red before the fix
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A member the program adds to a type of the library (T-P6-206, refused by the front end).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
