---
id: T-P6-185
title: "An object literal at a `Record<string, V>` is refused (TSL-E512)"
phase: P6
lane: front
status: in-progress
owner: wf167-impl-T-P6-185
claimed_at: 2026-12-25T06:10Z
size: M
priority: normal
depends_on: [T-P6-176]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/literal-at-a-record.test.ts"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/generality/**"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/translate/test/literal-at-a-record.test.ts"
  - "packages/translate/test/fixtures/literal-at-a-record/**"
  - "fixtures/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-391
---

# T-P6-185 — an object literal at a string-keyed plain object

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf161-impl-T-P6-176`, which met it with a literal of one variant; it does not depend on the variant.

## Goal
An object literal whose declared type is `Record<string, V>` (or an index signature) is a map of its entries, or a located refusal of the front end.

## Why
Type-valid and extracted, then refused by the translator. Loud, never a wrong value:

```ts
export const lit = (n: number): Record<string, number> => ({ k: n })
```

`TSL-E512`, "result at body[0].value: RecordK → Map<str, num> has no conversion": the literal is lowered as a record of its own keys. So is a module constant (`const T: Readonly<Record<string, U>> = { k: … }`). `{}` and `{ [k]: v }` at the same type are refused `TSL-E214` by the front end. `Object.fromEntries([["k", n]])` at the type is emitted.

## Read first
- `lowerObjectLiteral` in `packages/front/src/lower/expr.ts`; `mapIntoMap` in `packages/translate/src/convert.ts` (T-P6-176)
- `JsMap.fromEntries` in `lean/TsLean/Map.lean`: the ECMA-262 own-key order (integer keys first), which the entries of the map must have; T-P6-46, T-P2-158

## Instructions
1. Record the failure red through the real compiler. The `touches` list is a first guess: decide where the literal becomes a map (the lowering, or a conversion of a record value) and list the exact files in the claim commit.
2. Keep the evaluation order of the fields, the last value of a repeated key, and the own-key order of the result. A literal key named like a member of `Object.prototype` (`__proto__` first of all) must not become a wrong value.
3. If a record VALUE that is not a literal is converted too, its excess own keys are entries of the map in JavaScript: refuse it unless it is exact.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/literal-at-a-record.test.ts` → exit 0, red before the fix: Node against the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A computed key and a spread in such a literal.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
