---
id: T-P6-232
title: "A cast in a module constant that asserts a false tag is emitted and Lean rejects the module"
phase: P6
lane: translate
status: in-progress
owner: wf182-impl-T-P6-232
claimed_at: 2026-12-25T23:29Z
size: S
priority: normal
depends_on: [T-P6-222, T-P6-223]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/fixtures/mutation-model-run/harness.ts"
  - "packages/translate/test/constant-long-text.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/mutation-model-run-exprs.test.ts"
  - "packages/translate/test/mutation-model-run-stmts.test.ts"
  - "packages/translate/test/constant-false-tag-cast.test.ts"
  - "packages/translate/test/fixtures/constant-false-tag-cast/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-232 — false tag cast in a constant

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf178-impl-T-P6-223, from its probes. Loud (the module does not elaborate), never a wrong value.

## Goal
A module constant whose initialiser casts a record to a variant whose tag it does not have is a located refusal, as a constant that reads a false claim is.

## Why
```ts
interface S { readonly _tag: string; readonly v: number | undefined }
type A = { readonly _tag: "A"; readonly v: number | undefined }
type U = A | { readonly _tag: "B"; readonly v: number | undefined }
const tagOf = (a: A): string => a._tag
const Q: S = { _tag: "Q", v: 1 }
export const bad: string = tagOf(Q as A)
export const all = (u: U): string => u._tag
```

T-P6-223 checks the tag where the cast rebuilds the record (`expr.ts#emitExpr`, `claimsTag`), so the emitted initialiser is a model failure. The reference run (`model-run.ts`, the `assumeCast` case) judges a cast by `claims`, which looks at a stored union only, and answers that the constant completes: the proof `rfl` fails and Lean rejects the module. Before T-P6-223 the constant was the wrong value "A". A type predicate that claims the same is refused already (`claimsContents`).

## Read first
- `packages/translate/src/model-run.ts`: the `assumeCast` case, `claims`, `claimsContents`, `holds`
- `packages/translate/src/expr.ts`: `claimsTag`, `recordTags`, the `cast` branch of `emitExpr`

## Instructions
1. Red first: the constant above, a list cast to a list of variants, a record inside a record, an optional value; and a cast to a record that holds the tag as a literal field (`holds` compares the kind of a literal only).
2. Judge a cast by the same rule as the emission: the tag, at any depth, that the asserted type says and the operand's type does not.
3. A true cast stays emitted.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/constant-false-tag-cast.test.ts` → exit 0, red before the fix, and the module of the fixture elaborates in real Lean
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The value of a cast inside a function, which T-P6-223 checks.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
