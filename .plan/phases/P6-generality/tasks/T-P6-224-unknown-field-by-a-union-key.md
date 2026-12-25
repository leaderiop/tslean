---
id: T-P6-224
title: "`T[k]` with `k: \"a\" | \"b\"` on a `const` object literal whose fields are `unknown` is refused TSL-E101"
phase: P6
lane: front
status: in-progress
owner: wf179-impl-T-P6-224
claimed_at: 2026-12-25T22:20Z
size: S
priority: normal
depends_on: [T-P6-214]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/literal-union-keyed-record-access.test.ts"
  - "packages/front/test/unknown-field-by-union-key.test.ts"
  - "packages/front/test/fixtures/unknown-field-by-union-key/**"
  - "packages/translate/test/unknown-field-by-union-key.test.ts"
  - "packages/translate/test/fixtures/unknown-field-by-union-key/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-224 — unknown field by a key of a union of literals

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf177-impl-T-P6-214: found by the probe of that task. Loud: a located refusal.

## Goal
A read `rec[k]` whose key is one of the literal's own keys gives an `unknown` field as `rec.a` does.

## Why
```ts
interface H { readonly a: unknown; readonly b: unknown }
function show(v: unknown): string { return typeof v === "string" ? v : typeof v }
export function read(k: "a" | "b", h: H): string { const t: H = { a: h.a, b: 2 }; return show(t[k]) }
```
is refused: "an `unknown` value used as the operand of a cast". `literalUnionKeyedRead` emits a match on `k` whose last arm is `undefined as T`, a recorded assumption; at `T = unknown` that cast is a use of an `unknown` value. After a test (`t[k] !== undefined`, `Array.isArray(t[k])`) the whole match has the checker's narrowed type, not the carrier's.

## Read first
- `packages/front/src/lower/expr.ts`: `literalUnionKeyedRead`, `lowerFieldRead` (T-P6-214), `unknownReadType`

## Instructions
1. Red first: the example, with fields that are all `unknown` and with one that is not, not tested and after each test of T-P6-214.
2. The fallback arm stays a failure of the model: `undefined` is a value of the carrier, so an arm that gives it would be a wrong value where the key's type is wrong. Each arm reads its field through the one rule of a field.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/unknown-field-by-union-key.test.ts packages/translate/test/unknown-field-by-union-key.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form that is admitted
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A module constant that holds an `unknown` value (TSL-E101 at its declaration).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
