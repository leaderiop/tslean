---
id: T-P6-161
title: "`xs.find(claims)` with a type predicate gives the claimed variant's tag, a wrong value; a data field of the result is rejected by Lean"
phase: P6
lane: translate
status: claimed
owner: wf153-impl-T-P6-161
claimed_at: 2026-12-25T00:31Z
size: S
priority: critical-path
depends_on: [T-P6-145]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/narrowing-find.test.ts"
  - "packages/translate/test/fixtures/narrowing-find/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-161 — the element a `find` narrowed

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf149-impl-T-P6-145`: finding F2 of `wf149-rev-T-P6-145`. Also on `main` before T-P6-145, with another cause: there the narrowed place is stored at the union, here the call's result is typed at the variant.

## Goal
The result of `find` whose type is narrower than the receiver's element is the narrowed element: a predicate that lies is a model failure, or the read is Node's; never the claimed variant's tag.

## Why
Extracted with no diagnostic and emitted with no refusal. The checker types `xs.find(claims)` at `A | undefined`, `TsLean.Array.findM` keeps the element type `Union_S`, and nothing converts the one to the other. Measured on T-P6-145's branch:

```ts
type S = { readonly _tag: "A"; readonly a: string } | { readonly _tag: "B"; readonly b: number }
type A = Extract<S, { readonly _tag: "A" }>
function claims(x: S): x is A { return x !== undefined }
// Wrong value: Lean accepts them, and the tag is the literal "A" (or `true`) for [B, A], where Node reads "B".
export function tag(xs: readonly S[]): string { const f = xs.find(claims); return f === undefined ? "none" : f._tag }
export function tested(xs: readonly S[]): boolean { const f = xs.find(claims); return f !== undefined && f._tag === "A" }
export function chained(xs: readonly S[]): string | undefined { return xs.find(claims)?._tag }
export function indexed(xs: readonly S[]): string { const f = xs.find((x, i): x is A => i >= 0); return f === undefined ? "none" : f._tag }
// Rejected by Lean, also with a predicate that tells the truth or one the checker inferred.
export function data(xs: readonly S[]): string { const f = xs.find((x) => x._tag === "A"); return f === undefined ? "none" : f.a }
export function kind(xs: readonly (string | number)[]): number { const f = xs.find((x) => typeof x === "string"); return f === undefined ? 0 : f.length }
```

`tag` was run in Lean by the reviewer (`"A"` for `[B, A]`); for `tested`, `chained` and `indexed` the emitted text was read (the constant is in it), not evaluated.

## Read first
- the `libCall` case of `emitExpr`, `predicatePayload`, `presentPayloads`, `presentNarrowing`, `emitOptionalChainCall` in `packages/translate/src/expr.ts`; `Array.find` and `Array.find:idx` in `packages/translate/src/facade.ts`
- T-P6-134: the same missing conversion for `filter`, whose failure is loud. Whichever task lands second reuses the narrowing of a kept element the first one wrote.

## Instructions
1. Record the wrong values and the rejected reads red through the real compiler.
2. Take the found element through the narrowing a read of it uses (`variantNarrowing`, `typeofNarrowing`), a wrong one a model failure; refuse what has no narrowing (an intersection, T-P6-42).
3. Cover the optional-chain receiver (`o?.xs.find(claims)`), elements that are options, and a `find` that narrows nothing (its text must not change).
4. Check `packages/translate/src/model-run.ts` (`findRow`) for the same case.
5. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/narrowing-find.test.ts` → exit 0: Node-vs-Lean rows for each function above, with a predicate that tells the truth and one that lies
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- `filter` (T-P6-134). `findLast`, which is an opaque external today.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
