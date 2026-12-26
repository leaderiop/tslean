---
id: T-P6-225
title: "A list, an object or a function made of a record that a type predicate adds a field to is refused where nothing reads the field"
phase: P6
lane: translate
status: claimed
owner: wf186-impl-T-P6-225
claimed_at: 2026-12-25T22:36:43Z
size: M
priority: normal
depends_on: [T-P6-223]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/test/container-of-a-claimed-record.test.ts"
  - "packages/translate/test/fixtures/container-of-a-claimed-record/**"
  - "packages/translate/test/fixtures/field-added-by-predicate/**"
  - "packages/translate/test/field-added-by-predicate.test.ts"
  - "packages/translate/test/array-claimed-nils.test.ts"
  - "packages/translate/test/fixtures/array-claimed-nils/input.ts"
  - "packages/translate/test/fixtures/array-claimed-nils/refused.ts"
  - "fixtures/README.md"
  - "packages/translate/test/emission-throw-sweep.test.ts"
  - "packages/translate/test/layout-problems.test.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-405
---

# T-P6-225 — container of a claimed record

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf178-impl-T-P6-223, from its probes. A located refusal, never a wrong value.

## Goal
A list, an object, a function or a call that holds a record claimed to have more fields is emitted when the program uses only the fields the record is stored with.

## Why
```ts
interface B { readonly v: number | undefined }
interface Extra { readonly v: number | undefined; readonly z: number }
const isExtra = (b: B): b is Extra => b.v !== 5
function list(b: B): number { if (isExtra(b)) { const xs = [b]; return xs.length } return 0 }
function mapped(xs: readonly B[]): readonly (B | null)[] { return xs.map((x) => (isExtra(x) ? x : null)) }
function closure(b: B): number { if (isExtra(b)) { const f = () => b; return f().v ?? 0 } return 0 }
```

T-P6-223 gives a name, a conditional and an assignment the record the value is stored as (`expr.ts#heldRecord`, `namedType`). An element of an array literal, a field of an object literal and the result of a function land at the claimed type instead, so the three functions are refused `TSL-E500`. Before T-P6-223 these three were emitted (Lean infers `List B` and `B → B`), while the same shapes with a read of the field, or a landing at a written type, were rejected by Lean with their whole module.

## Read first
- `packages/translate/src/expr.ts`: `heldRecord`, `checkHeldRecord`, `heldAs`, `storedType`; the handoff log of T-P6-223

## Instructions
1. Red first: the three functions above, an object literal with no written type, a tuple, a nested list, a `filter` or a `find` after the `map`.
2. Extend the type the value is held at to these forms as one function of the expression (the elements of a literal, the result of a lambda, the element a callback returns), and read `xs[0]`, `o.f` and `f()` from it. Do not add a case per consumer.
3. A use of the added field through any of them stays refused where it is made.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/container-of-a-claimed-record.test.ts packages/translate/test/field-added-by-predicate.test.ts` → exit 0, the first red before the change, each function run in Node and in real Lean
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A claim that changes the type of a field the record has (T-P6-197).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
