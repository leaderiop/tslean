---
id: T-P6-164
title: "A value narrowed to some of its union's variants is emitted at the whole union (`u.k !== \"b\"` read as the declared rest)"
phase: P6
lane: translate
status: in-progress
owner: wf156-impl-T-P6-164
claimed_at: 2026-12-25T01:33Z
size: M
priority: normal
depends_on: [T-P6-134]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/narrowed-to-some-variants.test.ts"
  - "packages/translate/test/fixtures/narrowed-to-some-variants/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-164 — a value narrowed to some variants of its union

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf148-impl-T-P6-134`, which met it in a probe.

## Goal
A read of a tagged union the checker narrowed to several of its variants is a value of the union of those variants, and that value lands at the whole union.

## Why
Where the program also declares the rest (`NotB`), the two are two Lean inductives. `local` is extracted, emitted with no refusal and rejected by Lean (`some u` at `Union_Shape`); the other three are refused (`TSL-E512`, no conversion). Loud, never a wrong value:

```ts
export type Shape = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly s: string } | { readonly k: "c"; readonly n: number }
export type NotB = Extract<Shape, { k: "a" | "c" }>
export function tag(u: NotB): number { return u.k === "a" ? 1 : 2 }
export function local(u: Shape): NotB | null { if (u.k !== "b") return u; return null }
export function wide(u: Shape): Shape | null { if (u.k !== "b") return u; return null }
export function pass(u: Shape): number { return u.k !== "b" ? tag(u) : 0 }
export function wideList(us: readonly Shape[]): Shape[] { return us.filter((u) => u.k !== "b") }
```

T-P6-134 takes the elements of a `filter` and a `find` through `variantsNarrowing` (`expr.ts`); a local, a field and an index read do not use it.

## Read first
- `narrow`, `presentNarrowing`, `variantsNarrowing` in `packages/translate/src/expr.ts`; `plan` in `packages/translate/src/convert.ts`; T-P6-113, T-P6-134

## Instructions
1. Record the failures red through the real compiler: a local, a field, a tuple member, an array element, an option of the union.
2. Take the read through `variantsNarrowing`, a wrong narrowing a model failure.
3. Convert a union to one that holds all its variants, each of the same Lean record, constructor by constructor, as `plan` does for a union of primitive members.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/narrowed-to-some-variants.test.ts` → exit 0: Node against the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A field common to the remaining variants (`u.n` after `u.k !== "b"`), refused `TSL-E500` today.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
