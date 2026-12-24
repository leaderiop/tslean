---
id: T-P6-138
title: "`const x = xs.pop()` (or `shift()`) on a local builder whose elements may be nil emits ill-typed Lean"
phase: P6
lane: translate
status: in-progress
owner: wf146-impl-T-P6-138
claimed_at: 2026-12-24T21:01Z
size: S
priority: normal
depends_on: [T-P6-127]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/builders.ts"
  - "packages/translate/test/taken-nilable-elements.test.ts"
  - "packages/translate/test/fixtures/taken-nilable-elements/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-138 — an element taken out of an array of nilable elements

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf143-impl-T-P6-127`, which met it in a probe. No optional chain is needed to reproduce it, and it fails the same way without T-P6-127.

## Goal
A taking call (`pop`, `shift`) on an owned local whose elements may be nil hands out the element at the type TSIR records and agrees with Node, or is refused with a located code.

## Why
Extracted with no diagnostic, emitted with no refusal and rejected by Lean ("`x` has type `Option (Option JsNum)` but is expected to have type `Option JsNum`"), with or without `?.`:

```ts
export function plainPop(ys: (number | undefined)[]): number | undefined { const xs = [...ys]; const x = xs.pop(); return x }
export function chainPop(ys: (number | undefined)[]): number | undefined { const xs = [...ys] as (number | undefined)[] | undefined; const x = xs?.pop(); return x }
```

`emitTakenRead` returns `List.getLast?` / `List.head?` of the elements as it is, one `Option` too many. The library rows that read an element join it (`elementResult`, T-BLT-15). The failure is loud, never a wrong value.

## Read first
- `emitTakenRead` and `elementOptionOf` of `packages/translate/src/expr.ts` (hub), `TAKEN_ELEMENTS` of `packages/translate/src/builders.ts`, T-P0-79, T-BLT-15, T-P6-127

## Instructions
1. Record the failures red through the real compiler, for elements `T | undefined`, `T | null` and `T | null | undefined`: the last two make the result `T | null | undefined` (`TsLean.Nilable`).
2. Join the element into the result's carrier, or refuse.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/taken-nilable-elements.test.ts` → exit 0: Node-vs-Lean rows with an empty array, a nil element and a present one
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or deferred to the sentinel, §9.2)

## Out of scope
- The update of the local itself (T-P6-127).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
