---
id: T-P6-202
title: "The length of a list named from an `unknown` element after a nil test (`const x = xs[0]; if (Array.isArray(x)) return x.length`) is refused TSL-E500"
phase: P6
lane: front
status: in-progress
owner: wf170-impl-T-P6-202
claimed_at: 2026-12-25T10:41Z
size: S
priority: normal
depends_on: [T-P6-198]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/test/named-unknown-list.test.ts"
  - "packages/translate/test/fixtures/named-unknown-list/**"
  - "packages/translate/test/unknown-element-after-nil-test.test.ts"
  - "packages/translate/test/fixtures/unknown-element-after-nil-test/refused.ts"
  - "fixtures/README.md"
  - "packages/front/test/fixtures/unknown-holder-panic/input.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-202 — A name of an `unknown` element that is a list

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf169-impl-T-P6-198`: the type is recorded by the front end.

## Goal
A `const` bound to an `unknown` element after a nil test, narrowed by `Array.isArray`, is read at the list of `unknown` values, as the element in place and a local declared `unknown` are.

## Why
Measured on the branch of T-P6-198:

```ts
export function named(xs: unknown[]): number { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; if (Array.isArray(x)) return x.length } return -1 } // refused TSL-E500
export function inPlace(xs: unknown[]): number { return xs[0] !== null && xs[0] !== undefined && Array.isArray(xs[0]) ? xs[0].length : -1 }                  // emitted
export function param(v: unknown): number { return v !== null && v !== undefined && Array.isArray(v) ? v.length : -1 }                                         // emitted
```

The TSIR of `named` reads `x` in `x.length` at its declared `{}` (the empty record), and that of `inPlace` reads `xs[0]` at `unknown[]`. The refusal is loud.

## Read first
- The branch of a local in the lowering of an identifier, and `unknownReadType`, in `packages/front/src/lower/expr.ts`; `namesCarrier` in `packages/translate/src/expr.ts` (T-P6-198)

## Instructions
1. Record `named` red.
2. A read of such a name that the checker types as a list of `any` or `unknown` is recorded at `unknown[]`; the translator already extracts it. Every other read is as before.
3. Move the function `listed` of `unknown-element-after-nil-test/refused.ts` to a row.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/named-unknown-list.test.ts packages/translate/test/unknown-element-after-nil-test.test.ts` → exit 0, Node against the real Lean compiler
- [ ] the `--check` of the goldens, corpus and loop generators → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A list whose elements the checker types otherwise (`v is string[]`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
