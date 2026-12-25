---
id: T-P6-153
title: "A `Set` spread beside a `null` or `undefined` item emits Lean that does not build"
phase: P6
lane: translate
status: in-progress
owner: wf153-impl-T-P6-153
claimed_at: 2026-12-25T02:46Z
size: S
priority: normal
depends_on: [T-P6-112]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "fixtures/README.md"
  - "packages/translate/test/set-spread-beside-a-nil.test.ts"
  - "packages/translate/test/fixtures/set-spread-beside-a-nil/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-153 — a `Set` spread in a list of optional values

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf147-rev-T-P6-112`.

## Goal
The items of a `Set` spread are converted to the element type of the literal, as the items of an array spread are, or the literal is refused.

## Why
Measured on `main` and on the branch of T-P6-112, whose diff does not touch it:

```ts
const s = new Set<number>([1])
const a = [...s, null]             // (number | null)[]
const b = [...s, null, undefined]  // (number | null | undefined)[]
```

The emission appends the `List JsNum` of the set to a `List (Option _)` (`List (Nilable _)` for both nils): "failed to synthesize instance of type class HAppend (List JsNum) (List (Option _))". The module does not build. Loud, never a wrong value. The same literal over an array (`[...xs, null]` with `xs: number[]`) builds, and so does `const l: readonly (number | null)[] = [...s]`.

## Read first
- The `array` case of `emitExpr` in `packages/translate/src/expr.ts` (a spread of kind `set` is emitted at the type of the set itself)

## Instructions
1. Record the failure red through the real compiler for `null`, `undefined` and both, with the spread first and last, at a declared slot and at an `unknown` slot.
2. Convert the listed values of the set to the element type of the literal through the one conversion point. A pair with no conversion is a located refusal.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/set-spread-beside-a-nil.test.ts` → exit 0: Node against the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A `Map` spread.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
