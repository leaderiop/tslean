---
id: T-P6-307
title: "A record, a tuple and a union of tagged records are refused TSL-E512 at a place typed `unknown`"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P13-03]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/record-or-tuple-as-unknown.test.ts"
  - "packages/translate/test/fixtures/record-or-tuple-as-unknown/**"
  - "packages/translate/test/fixtures/union-of-kinds-as-unknown/refused.ts"
  - "packages/translate/test/union-of-kinds-as-unknown.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-307 — a record or a tuple at an `unknown` place

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf190-impl-T-P6-275 (instruction 3 of that task: another cause). Loud: a located refusal.

## Goal
A tuple, and a record where its keys are known, is its `unknown` value; where they are not known, the refusal says so.

## Why
```ts
function show(v: unknown): string { return typeof v }
export function a(p: readonly [string, number]): string { return show(p) }
export function b(p: { readonly x: number }): string { return show(p) }
export function c(): string { return show({ v: 1 }) }
export function d(s: { readonly k: "a"; readonly r: number } | { readonly k: "b" }): string { return show(s) }
```
Each is extracted, and the translator refuses it `TSL-E512`, "an opaque type has no conversion"; a list or a map of one too, and a union of kinds with a record member. The carrier has `arr` for a list and `obj` for the entries of an object. `intoUnknown` (`packages/translate/src/convert.ts`) has no rule for a product.

A tuple is a list of its members, each by its own conversion. A record is not only its declared fields: the value may have other own keys, which `Object.keys` of the carrier would not give, and `obj` keeps the order of the keys, which the Lean structure does not have. An exact value written in place has both.

## Read first
- `packages/translate/src/convert.ts`: `intoUnknown`, `tupleIntoTuple`, `unionIntoRecord`
- `lean/TsLean/Value.lean`: what reads `obj`
- `packages/front/src/ownership/exact.ts`: which flows ask for an exact value

## Instructions
1. Red first, against Node: a tuple of each kind, one that holds a union of kinds or an option, a nested one, and a list and a map of them.
2. Records: decide where the keys and their order are known, and state it. A value that may have another key, or another order that a read can tell, stays refused.
3. The refused rows of `packages/translate/test/union-of-kinds-as-unknown.test.ts` move with the forms that are admitted.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/record-or-tuple-as-unknown.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form that is admitted
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A `bigint` and a `Date`: the carrier has no value for them.
- A literal that holds an `unknown` value (T-P6-218).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P13-03, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P13-03 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P13-03. When that is done, this task needs only a short review that its own acceptance holds.
