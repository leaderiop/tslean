---
id: T-P6-113
title: "An array element or tuple member narrowed to a variant of a tagged union: `t[1]._tag === \"A\" ? t[1].a : …` emits ill-typed Lean"
phase: P6
lane: translate
status: in-progress
owner: wf143-impl-T-P6-113
claimed_at: 2026-12-24T18:32Z
size: S
priority: normal
depends_on: [T-P6-104]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/index-variant-narrowing.test.ts"
  - "packages/translate/test/fixtures/index-variant-narrowing/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-113 — an index read narrowed to a variant

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf137-impl-T-P6-104`, which met it in a probe. T-P6-104 narrows index reads of unions of primitive members only.

## Goal
A read of an array element or a tuple member whose type is a tagged union, after the checker has narrowed it to one variant, emits Lean that compiles and agrees with Node, as the same read of a local or a record field does, or is refused.

## Why
Measured on T-P6-104's branch, extracted with no diagnostic, emitted with no refusal and rejected by Lean ("Invalid field `a`: … of type `Union_S`"):

```ts
type S = { readonly _tag: "A"; readonly a: string } | { readonly _tag: "B"; readonly b: number }
export function member(t: readonly [number, S]): string { return t[1]._tag === "A" ? t[1].a : "b" }
export function whole(t: readonly [number, S]): string { if (t[1]._tag === "A") { const s = t[1]; return s.a } return "b" }
export function elem(xs: readonly S[]): string { return xs[0] !== undefined && xs[0]._tag === "A" ? xs[0].a : "b" }
```

`narrow` (locals) and the `field` case extract the variant record through `variantNarrowing` and `narrowedVariant`; `emitIndex` and `emitTupleRead` do not. The failure is loud (the module does not build), never a wrong value.

## Read first
- `narrow`, `variantNarrowing`, `narrowedVariant`, `memberNarrowing`, `presentKind`, `indexNarrowing`, `emitIndex`, `emitTupleRead` of `packages/translate/src/expr.ts` (hub), T-P2-80, T-P6-41, T-P6-104

## Instructions
1. Record the three failures red through the real compiler.
2. Narrow the present value through the declared union's own variant, a wrong narrowing a model failure, never a wrong value; include the option an index binding keeps (`const s = xs[0]`) and an optional tuple member.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/index-variant-narrowing.test.ts` → exit 0: Node-vs-Lean rows for an element, a plain and an optional tuple member, read whole, bound and through a field
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Unions of primitive members (T-P6-104).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
