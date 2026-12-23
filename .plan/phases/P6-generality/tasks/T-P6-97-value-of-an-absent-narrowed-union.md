---
id: T-P6-97
title: "The value of an absent union narrowed to one member: `return x`, `x || d`, `x ?? d` and `x?.length` after `if (x instanceof Date) …` emit ill-typed Lean"
phase: P6
lane: translate
status: in-progress
owner: wf136-impl-T-P6-97
claimed_at: 2026-12-23T10:11Z
size: S
priority: normal
depends_on: [T-P6-92]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/value-of-narrowed-unions.test.ts"
  - "packages/translate/test/fixtures/value-of-narrowed-unions/**"
  - "packages/translate/test/mutation-expr-s03.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-97 — the value of an absent, narrowed union

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf134-impl-T-P6-92`. T-P6-92 fixes the reads of such a value for its truthiness only; the reads of the value itself have the same cause and are not truthiness tests.

## Goal
A read of the value of a `T | null | undefined` whose `T` is a union of primitive members (or with a `Date`), after the checker has narrowed `T` to fewer members and while a nil is still possible, emits Lean that compiles and agrees with Node, or is refused.

## Why
Measured on T-P6-92's branch, extracted with no diagnostic, emitted with no refusal and rejected by Lean:

```ts
export function ret(x: string | Date | undefined): string | undefined { if (x instanceof Date) return "d"; return x }
export function orValue(x: string | Date | null): string { if (x instanceof Date) return "d"; return x || "none" }
export function nullish(x: string | Date | null | undefined): string { if (x instanceof Date) return "d"; return x ?? "none" }
export function chain(x: string | Date | undefined): number | undefined { if (x instanceof Date) return 1; return x?.length }
```

The read is typed `Option JsString` and its Lean value is still the `Option` of the declared sum (`narrow` in `expr.ts` returns no narrowing when the use type is an option): "Application type mismatch: … has type `Option Sum_StringOrDate`". The failure is loud (the module does not build), never a wrong value. Fields, tuple members and array elements read the declared option the same way.

Also measured by the reviewer of T-P6-92, the same cause in a second `typeof` test: `x: string | number | boolean | null`, `if (typeof x === "string" || typeof x === "boolean") …` emits `Sum_NumberOrBoolean.tsTypeof present_2` over a payload that is still `Sum_StringOrNumberOrBoolean` ("Application type mismatch", loud; `typeofTerm` in `expr.ts`). Fix it here with a row of its own.

## Read first
- `narrow`, `heldType` and `storedType` of `packages/translate/src/expr.ts` (hub), `typeofNarrowing` (`typeof-unions.ts`), T-P6-92, T-P6-57, T-P6-56

## Instructions
1. Record the four failures red through the real compiler, for `Option` and for `TsLean.Nilable`.
2. Narrow the payload where the value is read: an absent value stays absent, a present one is taken through `tsAs_<tag>`, a wrong narrowing a model failure, never a wrong value. Decide whether a nil test (`x === undefined`) and T-P6-92's truthiness test keep reading the declared option (their emission is right without a narrowing).
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/value-of-narrowed-unions.test.ts` → exit 0: Node-vs-Lean rows for a returned value, an argument, `||`, `&&`, `??` and `?.`, over a local, a field, a tuple member and an array element, with `null`, `undefined` and both
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] The same test has Node-vs-Lean rows for a second `typeof` test of an already narrowed union that may still be absent
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Narrowings the checker does not make.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
