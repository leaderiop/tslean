---
id: T-P6-175
title: "`xs[0] !== null && xs[0] !== undefined` over `unknown[]`, and the same over a tuple member of type `unknown`, is refused TSL-E500"
phase: P6
lane: translate
status: claimed
owner: wf167-impl-T-P6-175
claimed_at: 2026-12-25T07:14Z
size: S
priority: normal
depends_on: [T-P6-149, T-P6-173]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/unknown-element-nil-test.test.ts"
  - "packages/translate/test/fixtures/unknown-element-nil-test/**"
  - "packages/translate/test/unknown-tuple-member-narrowing.test.ts"
  - "packages/translate/test/fixtures/unknown-tuple-member-narrowing/refused.ts"
  - "packages/translate/test/unknown-element-names.test.ts"
  - "packages/translate/test/fixtures/unknown-element-names/input.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-175 — A nil test narrows an element of `unknown` values, and the next read of it has no emission

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf153-rev-T-P6-149`, who met it in a probe for the review of T-P6-149.

## Goal
An element of `unknown[]`, and a tuple member of type `unknown`, read in place after a nil test (`!== null`, `!== undefined`), is still the carrier for the next nil test and for the next `typeof`, as a local and a record field are.

## Why
The checker types the second read `{}`, `{} | null` or `{} | undefined`, and `carrierAt` has no extraction for these. Measured on the branch of T-P6-149:

```ts
export function member(t: [unknown, string]): string { return t[0] !== null && t[0] !== undefined ? "some" : "nil" }             // refused TSL-E500
export function element(xs: unknown[]): string { return xs[0] !== null && xs[0] !== undefined ? "some" : "nil" }                  // refused TSL-E500
export function tagged(t: [unknown, string]): string { return t[0] !== undefined && typeof t[0] === "number" ? "num" : "no" }     // refused TSL-E500
export function param(v: unknown): string { return v !== null && v !== undefined && typeof v === "number" ? "num" : "no" }        // emitted
export function field(r: { readonly u: unknown }): string { return r.u !== null && r.u !== undefined ? "some" : "nil" }           // emitted
```

The refusal is loud. Before T-P6-149 the tuple forms did worse: `member` was ill-typed Lean, and `tagged` answered the constant `"no"`, a wrong value.

## Read first
- `carrierAt`, `emitIndex`, `emitTupleRead`, `isMonadic` (case `index`) and the emission of a nil test and of `typeof` of a local and of a field declared `unknown` in `packages/translate/src/expr.ts`; T-P0-45, T-P6-100, T-P6-149

## Instructions
1. Record the functions `member`, `element` and `tagged` red.
2. A nil test and a `typeof` of such a read ask the declared type of the element or of the member, not the type of the node, and read the carrier. Such a read binds nothing.
3. Any other use of the read at `{}` keeps its refusal. Move the function `tagged` of the fixture of T-P6-149 to a row with a value.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/unknown-element-nil-test.test.ts packages/translate/test/unknown-tuple-member-narrowing.test.ts` → exit 0: both nils in both orders, then `typeof`, Node against the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A computed tuple index; a use of the read at `{}` other than a nil test or a `typeof`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
