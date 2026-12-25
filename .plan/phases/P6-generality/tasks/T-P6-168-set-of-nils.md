---
id: T-P6-168
title: "The elements of a `Set<undefined>` or `Set<null>` are read as strings, so the set is silently empty"
phase: P6
lane: front
status: in-progress
owner: wf157-impl-T-P6-168
claimed_at: 2026-12-25T01:45Z
size: S
priority: critical-path
depends_on: [T-P6-163]
human_gate: null
touches:
  - "packages/front/src/types/structural.ts"
  - "packages/front/test/set-of-nils.test.ts"
  - "packages/front/test/fixtures/set-of-nils/**"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/codes.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/collection-constructor-refusals.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-385                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-168 — a set whose elements are nils

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf155-impl-T-P6-163`.

## Goal
A `Set<undefined>`, a `Set<null>` or a set of an option is a located refusal, as such a `Map` key already is (`TSL-E113`), or is modelled exactly. No emission treats its elements as strings.

## Why
`TsLean.JsKey` has the constructors `num`, `str` and `bool` only. `setKey` (`packages/translate/src/facade.ts`) answers `JsKey.str` for every other element type, so the elements are read by a `filterMap` that keeps the string keys. The Lean compiler accepts these three, and each computes on a set that cannot hold `undefined`; in Node a set holding `undefined` gives `[undefined]`, `1` and `1`:

```ts
export function direct(s: Set<undefined>): (number | undefined)[] { return [...s] }
export function loc2(s: Set<undefined>): number { const xs = [...s]; return xs.length }
export function iter(s: Set<undefined>): number { let n = 0; for (const x of s) n++; return n }
```

`const xs: (number | undefined)[] = [...s]` was rejected by Lean until T-P6-163 gave the local its type; it is accepted since then and has the same wrong meaning. Building such a set (`s.add(undefined)`) and `(s: Set<number | undefined>) => [...s]` are rejected by Lean, which is loud.

## Read first
- The `Map` and `Set` cases of `packages/front/src/types/structural.ts` (`isMapKey`), `setKey` in `packages/translate/src/facade.ts`, `setValues` in `packages/translate/src/expr.ts`, T-P6-146

## Instructions
1. Record the failures red against Node.
2. Refuse the element types that no `JsKey` constructor holds. Find what the corpora have of them first (records, arrays, enums, literal unions), so that nothing now translated correctly is refused.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/set-of-nils.test.ts` → exit 0
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A new constructor of `JsKey`, unless the refusal costs coverage.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
