---
id: T-P6-337
title: "A record whose tag is optional (`{ _tag?: \"A\"; v: number }` written in place, or a spread of one) is taken for the variant `A` of a union: its tag is always `\"A\"` in Lean, a silent wrong value"
phase: P6
lane: front
status: in-progress
owner: wf196-impl-T-P6-337
claimed_at: 2026-12-26T17:29Z
size: S
priority: critical-path
depends_on: [T-P6-243]
human_gate: null
touches:
  - "packages/front/src/types/structural.ts"
  - "packages/front/test/optional-tag-is-no-variant.test.ts"
  - "packages/front/test/fixtures/optional-tag-is-no-variant/**"
  - "packages/translate/test/text-cast-to-a-tag.test.ts"
  - "packages/translate/test/fixtures/text-cast-to-a-tag/optional-tag.ts"
  - "fixtures/README.md"
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/translate/test/optional-tag-is-no-variant.test.ts"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
  - "packages/front/src/ownership/exact.ts"
  - "spec/components/007-ownership-tier1.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-423
---

# T-P6-337 — a record with an optional tag is no variant

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf189-impl-T-P6-243, from its probes. **Silent: Lean's value is not Node's, with no cast, predicate or assertion.**

## Goal
A record type is the variant record of a union only if its tag field is required, as the variant's is.

## Why
```ts
type U = { readonly _tag: "A"; readonly v: number } | { readonly _tag: "B"; readonly v: number }
interface O { _tag?: "A"; v: number }
export function fromInput(x: { readonly _tag?: "A"; readonly v: number }): string { return x._tag ?? "none" }
export function copied(t: string): string { const q: O = { v: 1 }; const a: O = { ...q, v: t.length }; return a._tag ?? "none" }
const inlineArg = (x: { readonly _tag?: "A"; readonly v: number }): string => x._tag ?? "none"
export function inlineParam(t: string): string { return inlineArg({ v: t.length }) }   // refused TSL-E500, Node "none"
```
`claimantOf` (`packages/front/src/types/structural.ts`) compares the optionality of every field but the tag: `tagged.optional` is not asked. The parameter of `fromInput` and the spread in `copied` are therefore the record `UA`, which holds no tag. On `main` `copied` gives `"A"` in real Lean where Node gives `"none"`. Since T-P6-243 the spread checks the tag of what it copies, so `copied` is a model failure; the parameter of `fromInput` is still the variant (read in the TSIR and the emission, not run).

Measured: with `tagged.optional ||` added to that test, every function above but `fromInput` (not run) gives Node's value in real Lean, and `inlineParam` is emitted.

## Read first
- `packages/front/src/types/structural.ts`: `claimantOf`, `variantRecordOf`, `unsettledRecords`
- `packages/translate/test/fixtures/text-cast-to-a-tag/optional-tag.ts` and its test, which accepts a model failure until this task

## Instructions
1. Red first: the functions above, a boolean tag, a tag that is `"A" | undefined` and required, a generic instance, in Node and in real Lean.
2. Ask for a required tag in `claimantOf`. Look for the same omission wherever else a record is matched with a variant (front and `convert.ts#tagOfRecord`).
3. Make the row of T-P6-243 (`copied`) ask for Node's value alone.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/optional-tag-is-no-variant.test.ts packages/translate/test/text-cast-to-a-tag.test.ts` → exit 0, the new rows red before the fix
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The check of a tag where a record is made (T-P6-243).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
