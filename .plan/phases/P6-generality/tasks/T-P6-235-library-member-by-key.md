---
id: T-P6-235
title: "`xs[\"length\"]`, `s[\"length\"]` and `set[\"size\"]` are extracted as index reads at a string: the emitted Lean does not elaborate"
phase: P6
lane: front
status: in-progress
owner: wf190-impl-T-P6-235
claimed_at: 2026-12-26T07:16Z
size: S
priority: normal
depends_on: [T-P6-206, T-P6-214]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/library-member-by-key.test.ts"
  - "packages/front/src/origin.ts"
  - "packages/front/test/fixtures/branded-string-intersection/input.ts"
  - "packages/front/test/error-constructors.test.ts"
  - "packages/front/test/unknown-element-is-array.test.ts"
  - "packages/front/test/fixtures/unknown-element-is-array/input.ts"
  - "packages/front/test/fixtures/unknown-element-is-array/refused.ts"
  - "packages/translate/test/field-added-by-predicate.test.ts"
  - "packages/front/test/fixtures/library-member-by-key/**"
  - "packages/translate/test/library-member-by-key.test.ts"
  - "packages/translate/test/fixtures/library-member-by-key/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-235 — a member of a library value read by a string key

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf180-impl-T-P6-206`: found by the probe of that task. Older than T-P6-206. No wrong meaning is accepted: Lean refuses the emitted module, but no declaration is refused at its line.

## Goal
A member of an array, a tuple, a string or a `Set` read by a string key has the verdict of the same read written with a dot.

## Why
Measured on 9e522757b and on the branch of T-P6-206:

```ts
export function a(x: number[]): number { return x["length"] }     // extracted: TsLean.Array.getIndex x (JsString "length")
export function s(x: string): number { return x["length"] }       // extracted: TsLean.JsString.get x (JsString "length")
export function z(x: Set<string>): number { return x["size"] }    // extracted: TsLean.Array.getIndex x (JsString "size")
```

`lowerElementAccess` turns a literal key into a field read for a record only (`recordElementKey`), and any other receiver is an `index` read. A `Map` is refused TSL-E214 by `refusePlainObjectRead`. Written with a dot, each read is emitted (`TsLean.Array.length x`, `x.size`).

## Read first
- `packages/front/src/lower/expr.ts`: `lowerPropertyAccess`, `lowerElementAccess`, `recordElementKey`, `refusePlainObjectRead`, `refuseAddedMember` (T-P6-206)

## Instructions
1. Red first: each receiver, with a literal key, a `const` key and a key typed as a literal, under `?.` too; and a key that names a method, a member the program adds (`interface Array<T> { isEmpty: boolean }`, refused TSL-E214 with a dot) and an array index written as text (`xs["0"]`).
2. Lower the read by one rule for both spellings, not a second list of members. A form the model does not hold is refused where it stands.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/library-member-by-key.test.ts packages/translate/test/library-member-by-key.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each admitted form
- [ ] The goldens and corpus checks exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Keys of a `Map` and of a plain object.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
