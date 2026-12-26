---
id: T-P6-251
title: "A record that a type predicate claims is a text (`{ length: number }` tested by `x is string`) is emitted as the record at a text's place: Lean rejects the module"
phase: P6
lane: translate
status: in-progress
owner: wf190-impl-T-P6-251
claimed_at: 2026-12-26T15:06Z
size: S
priority: normal
depends_on: [T-P6-244]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/record-claimed-as-text.test.ts"
  - "packages/translate/test/fixtures/record-claimed-as-text/**"
  - "packages/translate/test/mutation-model-run-exprs.test.ts"
  - "packages/translate/test/mutation-model-run-stmts.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-251 — a record claimed to be a text

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf183-impl-T-P6-244, from its probes. The module is rejected by Lean, so no wrong value is silent.

## Goal
A read of a place that is stored as a record, where a type predicate claims its value is of a type with no fields (a text), has a located refusal, whatever the read is used for.

## Why
```ts
interface Len { readonly length: number }
const isText = (x: Len): x is string => true
export function length(x: Len): number { return isText(x) ? x.length : 0 }
export function returned(x: Len): string { return isText(x) ? x : "" }
```

`Len` is satisfied by a text, so the checker accepts the predicate, and the Lean value is still the structure `Record_Len`. The reads are emitted as `TsLean.JsString.length x` and `x`: `Application type mismatch: x has type Record_Len but is expected to have type JsString`. The same holds for an argument of a function, a name (`const y = x`), a field (`h.l`) and the option of the record. A list filtered by the predicate, and a claim that the record is an array, a tuple, a set or a map, are refused `TSL-E500` ("to a type the model has no narrowing to").

T-P6-244 decides which property a value of a given type has. Here the type itself is not the one the value is stored at, so its rule does not apply.

## Read first
- `packages/translate/src/expr.ts`: `claimedContainer` (a claim is asked only where both types are containers), `elementNarrowing`, `storedReceiver`

## Instructions
1. Red first: a field read, an argument, a return, a name, a field path, an option of the record, an element of a list.
2. Decide it where a claim about a container is decided (`claimedContainer`): a container claimed to be of a type that is no container is a claim with no narrowing. No list of consumers.
3. Probe the other pairs the checker accepts (a record of optional fields, `{ readonly size: number }`, a union of kinds with a record member) and cover those with the same cause.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/record-claimed-as-text.test.ts packages/translate/test/field-added-by-predicate.test.ts` → exit 0, the first red before the fix, the rest of the module elaborated by real Lean
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A field claimed of a value that is no record (T-P6-244).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
