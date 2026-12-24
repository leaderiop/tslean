---
id: T-P6-140
title: "An option of a tagged union narrowed to one variant (`if (u?._tag === \"B\") …; return u?._tag`) is read as that variant's record and emits ill-typed Lean"
phase: P6
lane: translate
status: in-progress
owner: wf146-impl-T-P6-140
claimed_at: 2026-12-24T19:50Z
size: S
priority: normal
depends_on: [T-P6-128]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/narrowed-nilable-variant.test.ts"
  - "packages/translate/test/fixtures/narrowed-nilable-variant/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-140 — an absent union narrowed to one variant

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf143-rev-T-P6-128`, the reviewer of T-P6-128, who met it in a probe.

## Goal
A local declared `U | undefined`, `U | null` or `U | null | undefined`, for a tagged union `U`, read whole or for its tag after the checker has narrowed `U` to one variant while a nil is still possible, emits Lean that compiles and agrees with Node, or is refused.

## Why
Extracted with no diagnostic, emitted with no refusal and rejected by Lean ("Invalid field `_tag`: … of type `Union_U`", and "Invalid field `a`" for `value`):

```ts
export type U = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string }
export function rest(u: U | undefined): string | undefined { if (u?._tag === "B") return "b"; return u?._tag }
export function restBoth(u: U | null | undefined): string | undefined { if (u?._tag === "B") return "b"; return u?._tag }
export function value(u: U | undefined): U | undefined { if (u?._tag === "B") return undefined; return u }
```

The checker types the second read `A | undefined`, so the receiver is an option of a record, and the Lean value is still the option of the declared union (`narrow` in `expr.ts` returns no narrowing when the use type is an option). T-P6-97 fixed the same cause for a union of primitive members. It is loud, never a wrong value, and `rest` and `value` fail without T-P6-128's rule. The same read after a write in the narrowed branch (`if (x?._tag === "B") { x = undefined } return x?._tag`) fails the same way.

## Read first
- `narrow`, `optionTagUnion` and `emitOptionTag` in `packages/translate/src/expr.ts`; T-P6-97 (its fix for primitive members), T-P6-128, T-P2-81

## Instructions
1. Record the failure red through the real compiler, for the three nil forms, the tag and the whole value.
2. Narrow the option of the declared union to the option of the variant at one place, so the tag read and the value read share it. Probe a field and a tuple member as the receiver too.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/narrowed-nilable-variant.test.ts` → exit 0: Node-vs-Lean rows with each nil and a present value of each variant
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or deferred to the sentinel, §9.2)

## Out of scope
- An alias of a tagged union with a nil (T-P6-139).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
