---
id: T-P6-179
title: "typeof of an option a false predicate narrowed answers by the claimed type, not by the value"
phase: P6
lane: translate
status: in-progress
owner: wf164-impl-T-P6-179
claimed_at: 2026-12-25T05:12Z
size: S
priority: critical-path
depends_on: [T-P6-172]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/typeof-of-narrowed-option.test.ts"
  - "packages/translate/test/narrowed-to-nil.test.ts"
  - "packages/translate/test/fixtures/typeof-of-narrowed-option/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-179 — `typeof` of a narrowed option reads the value

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf158-impl-T-P6-172`.

## Goal
A type test of an option of a union of primitive members a type predicate narrowed gives Node's answer, or fails the model. It never gives the answer of the claimed type.

## Why
A silent wrong value, measured on T-P6-172's branch in the real compiler:

```ts
type Text = string | number | boolean
const maybeStr = (x: Text | null): x is string | null => x !== true
export function f(x: Text | null): boolean { return maybeStr(x) ? typeof x === "string" : false }
export const v = f(1) // Node: false. Lean: true
```

The `typeTest` form of `expr.ts` emits the operand where it is held (`{ held: true }`, the option of the declared union), but decides the test from the claimed type (`typeofDecision(expr.arg.type, …)`): `string | null` is a string when present, so the test is `!isNone`. Where the claim keeps two kinds or more (`x is string | number | null`) the constructor is read and the answer is right. The reference run of a constant answers as Node does, so the constant is emitted with the wrong value.

## Read first
- the `typeTest` form, `heldType` and `typeofDecision` in `packages/translate/src/expr.ts`; T-P6-97, T-P6-145, T-P6-172

## Instructions
1. Record the failure red: `typeof`, `Array.isArray` and `instanceof Date` of a local, a field, a tuple member and an array element that may be absent, each claimed one kind.
2. Decide the test from the type the operand is held at, when it is wider than the claimed one.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/typeof-of-narrowed-option.test.ts` → exit 0, every row run in Node and in the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- Values that are not an option: they are narrowed before the test, and a false claim fails.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
