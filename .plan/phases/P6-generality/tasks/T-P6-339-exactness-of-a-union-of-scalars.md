---
id: T-P6-339
title: "`JSON.stringify(x)` of a union of texts or of scalars is refused as a value that is not exact: `x: \"a\" | \"b\"`, `x: string | number`"
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2027-01-01T01:33Z
size: S
priority: normal
depends_on: [T-P6-297, T-P6-301]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/stringify-union-of-scalars.test.ts"
  - "packages/front/test/fixtures/stringify-union-of-scalars/**"
  - "packages/translate/test/stringify-union-of-scalars.test.ts"
  - "packages/translate/test/fixtures/stringify-union-of-scalars/**"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/test/mutation-forms.test.ts"
  - "packages/translate/src/adapters/json.ts"
  - "packages/translate/test/adapter-json.test.ts"
  - "packages/front/test/adapter-json.test.ts"
  - "packages/front/test/json-stringify-absent.test.ts"
  - "packages/translate/test/mutation-convert-json.test.ts"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "vitest.config.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/changes/CCR-EL-807.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-807
---

# T-P6-339 — exactness of a union of scalars

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf193-impl-T-P6-301, from the review of T-P6-301. No wrong value: a refusal of a fact.

## Goal
A value whose type is a union of texts, or of scalars, has no key, so a reflective operation on it is exact.

## Why
```ts
export function f(x: "a" | "b"): string { return JSON.stringify(x) }                                    // TSL-E305
export function g(x: string | number): string { return JSON.stringify(x) }                              // TSL-E305
export function h(x: "a" | "b"): string { return JSON.stringify(x, (k: string, v: string) => v) }        // TSL-E305
export function i(x: "a" | "b" | null): string { return JSON.stringify(x, (k: string, v: string | null) => v) } // TSL-E305
```

"Reflective operation on l:x, whose runtime key set is not provably the static type". `x: string` and `x: 1 | 2` pass. `ownership/exact.ts` asks `isPrimitiveType`, which reads the kind of the type and answers `false` for a `ref`, also where its declaration is an `enum` or a `typeofUnion` whose members are all scalars. T-P6-301 makes its own rule accept `h` and `i`; this one still refuses them.

## Read first
- `packages/front/src/ownership/exact.ts`: each use of `isPrimitiveType` (`flowExact`, `nestedExact`, the pair test of the retyping)
- `packages/tsir/src/decls.ts`: `isPrimitiveType`, `memberKindOf`

## Instructions
1. Red first: the four functions, a field and an element of such a type inside a record or a list, an alias, and a union with a record or a list member (which must stay judged as it is).
2. One reading of "this type holds only scalars" by the declaration, at every use in the file, not at the operand only.
3. Then see what the form of `JSON.stringify` and the translator do with such an operand: emitted and right in Lean against Node, or a located refusal.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/stringify-union-of-scalars.test.ts packages/translate/test/stringify-union-of-scalars.test.ts` → exit 0, red before the fix
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The replacer of `JSON.stringify` (T-P6-301).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
