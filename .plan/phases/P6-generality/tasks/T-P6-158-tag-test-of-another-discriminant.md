---
id: T-P6-158
title: "`k._tag === \"q\"` on a union discriminated by another field (`kind`) compares the `kind`, a wrong value"
phase: P6
lane: translate
status: claimed
owner: wf152-impl-T-P6-158
claimed_at: 2026-12-24T23:45Z
size: S
priority: critical-path
depends_on: [T-P6-145]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/tag-test-of-another-discriminant.test.ts"
  - "packages/translate/test/fixtures/tag-test-of-another-discriminant/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-158 — a `_tag` test on a union that `_tag` does not discriminate

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf149-impl-T-P6-145`, who met it in a probe. Not caused by T-P6-145.

## Goal
`x._tag === "…"` compares the field `_tag` of the value, or is refused; never the union's discriminant when that is another field.

## Why
Extracted and emitted with no diagnostic. The emitted text, read on T-P6-145's branch (not yet run in Lean):

```ts
type K = { readonly kind: "x"; readonly _tag: string } | { readonly kind: "y"; readonly _tag: string }
export function kindTag(k: K): boolean { return k._tag === "q" }                      // Union_K.tsTag k == "q": compares `kind`
export function kindTagN(k: K): boolean { return k.kind === "x" && k._tag === "q" }   // the constant false after the narrowing
```

With `{ kind: "x", _tag: "q" }` Node answers `true` to both. The front writes `typeTest tagEq` for every `x._tag === "…"` (`typeTestFromComparison`), and the `tagEq` branch of `emitExpr` reads the union's tag, or the narrowed variant's, without asking whether `tagField` is `_tag`. The field read `k._tag` does ask, and is refused.

## Read first
- the `typeTest` case of `emitExpr`, `storedUnionTag`, `optionTagFn` (called with no name there) in `packages/translate/src/expr.ts`; `typeTestFromComparison` in `packages/front/src/lower/expr.ts`

## Instructions
1. Record both wrong values red through the real compiler, and the option form `k?._tag === "q"`.
2. Where the union's (or the variant's union's) `tagField` is not `_tag`: refuse the test on the whole union, as the field read is, and compare the variant record's own `_tag` field on a narrowed value.
3. Check the same case in `packages/translate/src/model-run.ts` (`tagEq` reads the union's `tagField`).
4. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/tag-test-of-another-discriminant.test.ts` → exit 0: Node-vs-Lean rows for the narrowed value, a refusal or Node's value for the whole union and for the option
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- The tag of a value a predicate narrowed wrongly (T-P6-145).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
