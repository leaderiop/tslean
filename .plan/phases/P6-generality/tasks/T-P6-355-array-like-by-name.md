---
id: T-P6-355
title: "`const o = { length: n }; Array.from(o, f)` is refused, though the object has no index: `Array.from` does not judge the object it reads as exact"
phase: P6
lane: front
status: claimed
owner: obj-O7-rev-421
claimed_at: 2027-01-01T00:27Z
size: S
priority: normal
depends_on: [T-P6-293, T-P6-297]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/tsir/src/builtins/external-operands.ts"
  - "packages/front/test/array-like-by-name.test.ts"
  - "packages/front/test/fixtures/array-like-by-name/**"
  - "packages/front/test/external-lossy-arguments.test.ts"
  - "packages/translate/test/array-like-by-name.test.ts"
  - "packages/translate/test/fixtures/array-like-by-name/**"
  - "packages/tsir/test/external-operands.test.ts"
  - "spec/README.md"
  - "packages/translate/test/external-lossy-arguments.test.ts"
  - "packages/front/test/fixtures/external-lossy-arguments/input.ts"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/container-of-a-claimed-record.test.ts"
  - "fixtures/provenance/packages_front_test_fixtures_array-like-by-name_tsconfig.json_input.ts.md"
  - "fixtures/provenance/packages_translate_test_fixtures_array-like-by-name_tsconfig.json_input.ts.md"
  - "vitest.config.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/CCR-EL-805.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/013-tsl-report.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-805
---

# T-P6-355 — an object `Array.from` reads by index, through a name

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf191-impl-T-P6-293, from its probes. Loud (`TSL-E214`), never a wrong value.

## Goal
`Array.from(o, f)` where the program shows that `o` has only the keys of its type is accepted as the same object written at the call is.

## Why
```ts
export const viaName = (n: number): number[] => { const o = { length: n }; return Array.from(o, () => 0) }
```

`Array.from` reads each index below the `length`, and an index the type does not declare may be there: `const o: { length: number } = xs`. So T-P6-293 accepts an object written at the call, and refuses any other. The front end already knows which records are exact (spec 007 §6, R-Exact), but it asks for exactness only at the operand of a member with a `reflects` fact. `Array.from` has none: with one, an array, a set, a map or a tuple given to it is refused `TSL-E305`, since the fact holds for every type of the operand.

## Read first
- `packages/tsir/src/builtins/catalogue.ts`: `REFLECTS`
- `packages/front/src/ownership/exact.ts`: the reader of `reflects`
- `packages/tsir/src/builtins/external-operands.ts`: the use `iterate` of a record

## Instructions
1. Red first: `viaName`; an object with indexes through a name; a parameter with `//@ exact o`; an array given at `{ length: number }` (refused); an array, a set, a map, a string and a tuple (accepted as before).
2. The operand of `Array.from` must be exact only when it is a record read by index (`arrayLikeOf`). An exact one is judged as the object written at the call: the keys of its type, with an optional index as `undefined` or its value.
3. The rows `viaName` and `viaParameter` of `external-lossy-arguments` follow.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/array-like-by-name.test.ts packages/translate/test/array-like-by-name.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for a whole length, a fraction and a given index
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
