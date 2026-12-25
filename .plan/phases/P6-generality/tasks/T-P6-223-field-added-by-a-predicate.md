---
id: T-P6-223
title: "A field that a type predicate adds to a record (`b is B & { z: number }`) is emitted as a projection Lean rejects"
phase: P6
lane: translate
status: claimed
owner: wf178-impl-T-P6-223
claimed_at: 2026-12-25T14:14Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/field-added-by-predicate.test.ts"
  - "packages/translate/test/expr.test.ts"
  - "packages/translate/test/mutation-expr-s03.test.ts"
  - "packages/translate/test/fixtures/field-added-by-predicate/**"
  - "fixtures/README.md"
  - "packages/translate/src/effect.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-223 — field added by a predicate

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf177-impl-T-P6-220, from its probes. Loud (the module does not elaborate), never a wrong value.

## Goal
A read of a field that the record a place is stored as does not have is a located refusal at the function that reads it, not a rejected module.

## Why
```ts
interface B { readonly v: number | undefined }
function isExtra(b: B): b is B & { readonly z: number } { return true }
export function extra(b: B): number { return isExtra(b) ? b.z : 0 }
```

is emitted as `if isExtra b then b.z else 0`, and Lean rejects it: "Invalid field `z`: The environment does not contain `….z`". Every other declaration of the module is lost with it. `expr.ts#storedReceiver` (T-P6-197) keeps the claimed record as the type of the receiver when the stored one has no field of that name; T-P6-197 and T-P6-203 record the limit in their handoff logs only.

## Read first
- `packages/translate/src/expr.ts`: `storedReceiver`, `storedType`, the `field` case, `memberFieldReceiver` (the same refusal for a union, T-P6-42)
- The handoff logs of T-P6-197 and T-P6-203

## Instructions
1. Red first: the function above; the field read through a parameter, a local, a nested field, an element and a `?.`; a field added at type `unknown`.
2. Decide at the place that finds the stored receiver: the field is not in the record Lean holds, so the read is refused `TSL-E500`. A program that gives the value (the object does own `z`) has no such value in the model either.
3. An open record that keeps its other keys (T-P6-160) is another case: say whether it has the field.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/field-added-by-predicate.test.ts` → exit 0, red before the fix, and the module of the fixture elaborates in real Lean
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A claim that changes the type of a field the record has (T-P6-197).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
