---
id: T-P6-198
title: "An element of `unknown[]` or a tuple member of type `unknown`, passed whole, bound to a name or given to `Array.isArray` after a nil test of it, is refused TSL-E500"
phase: P6
lane: translate
status: in-progress
owner: wf169-impl-T-P6-198
claimed_at: 2026-12-25T08:41Z
size: S
priority: normal
depends_on: [T-P6-175]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/fixtures/unknown-element-names/unchecked/input.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/unknown-element-after-nil-test.test.ts"
  - "packages/translate/test/fixtures/unknown-element-after-nil-test/**"
  - "packages/translate/test/unknown-element-nil-test.test.ts"
  - "packages/translate/test/fixtures/unknown-element-nil-test/refused.ts"
  - "packages/translate/test/unknown-element-names.test.ts"
  - "packages/translate/test/fixtures/unknown-element-names/input.ts"
  - "vitest.config.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-198 — After a nil test, only the next nil test and `typeof` read the carrier of an `unknown` element

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf167-impl-T-P6-175`: these uses are out of scope there.

## Goal
An element of `unknown[]`, and a tuple member of type `unknown`, read at `{}`, `{} | null` or `{} | undefined` after a nil test, is the carrier where it lands at an `unknown` place or is given to `Array.isArray`, as a local and a record field are.

## Why
Measured on the branch of T-P6-175; each function is refused `TSL-E500` (`an unknown element read at … has no narrowing of the carrier`), and each has a value over a parameter typed `unknown`:

```ts
function show(v: unknown): string { return v === undefined ? "undefined" : v === null ? "null" : "other" }
export function passed(xs: unknown[]): string { return xs[0] !== null && xs[0] !== undefined ? show(xs[0]) : "no" }
export function bound(xs: unknown[]): string { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; return typeof x === "string" ? x : "other" } return "nil" }
export function list(xs: unknown[]): string { return xs[0] !== undefined && Array.isArray(xs[0]) ? "list" : "no" }
```

The refusal is loud.

## Read first
- `testedCarrier`, `carrierAt`, `emitExpr` and the case `typeTest` in `packages/translate/src/expr.ts`; T-P6-100, T-P6-149, T-P6-175

## Instructions
1. Record the three functions red.
2. `Array.isArray` of such a read asks the carrier (`testedCarrier`). A read whose flow site is an `unknown` place, and the initialiser of a `const` that is then only tested, are the carrier. A name recorded at `{}` and used in any other way stays refused.
3. Move the functions of `unknown-element-nil-test/refused.ts` that get a value to rows.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/unknown-element-after-nil-test.test.ts packages/translate/test/unknown-element-nil-test.test.ts packages/translate/test/unknown-element-names.test.ts` → exit 0, Node against the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A read whose record type the front end refuses (`return xs[0]` at `unknown` after a nil test, `TSL-E305`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
