---
id: T-P6-253
title: "A place `T | undefined` that a type predicate claims is `string & { … }` keeps its option: `e.length` is emitted at `Option JsNum`, and a false claim reads `undefined` where Node throws"
phase: P6
lane: front
status: claimed
owner: wf185-impl-T-P6-253
claimed_at: 2026-12-25T23:55:19Z
size: S
priority: critical-path
depends_on: [T-P6-244]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/test/present-by-claimed-intersection.test.ts"
  - "packages/translate/test/fixtures/present-by-claimed-intersection/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-253 — a place claimed present by an intersection

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf183-rev-T-P6-244, from the probes of its review. Older than T-P6-244: the emission of `main` at 9ab6ec331 is the same.

## Goal
A read of a place `T | undefined` (or `null`, or both) that a type predicate claims is an intersection without the nil is a read of the present value, as it is after a predicate that claims `T`.

## Why
```ts
interface Truth { readonly toBool: boolean }
const q = (x: string | undefined): x is string & Truth => true
export function b(e: string | undefined): number { return q(e) ? e.length : 0 }
export function el(e: string | undefined): string | undefined { return q(e) ? e[0] : "" }
```

is emitted as `if q_3 then (Option.map JsString.length e) else 0`: Lean rejects it (`Option JsNum` at a `JsNum`). A union of literals and a list do the same. `e[0]` read at `string | undefined` elaborates: `Option.bind e (fun p => JsString.get p 0)`, which is `undefined` when the claim is false, where Node throws a TypeError. After `x is string` the option is taken with `getDM` and a false claim is a model failure; a record (`R & Truth`) is right too.

The checker's type `string & Truth` has no TSIR shape, so `lowerIdentifier` keeps the type the local is declared at, with its nil. The checker does know that the nil is gone.

## Read first
- `packages/front/src/lower/expr.ts`: `lowerIdentifier`, the comment "Flow narrowing can leave a type with no TSIR shape"

## Instructions
1. Red first: a string, a union of literals, an enum, a list, a set, a `Date`; each nil; a `.length`, an element, the value returned and passed; a true and a false claim, Node against Lean.
2. Where the narrowed type has no shape, keep the declared type without the nils the checker says are gone. One rule for every such type, not a list of kinds. Look for the same fallback at a field and at an element.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/present-by-claimed-intersection.test.ts packages/translate/test/field-added-by-predicate.test.ts` → exit 0, the first red before the fix, Node against real Lean
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A field the intersection claims (T-P6-223, T-P6-244).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
