---
id: T-P6-214
title: "`e[\"v\"]` of a field declared `unknown` is refused after a test where `e.v` is accepted"
phase: P6
lane: front
status: in-progress
owner: wf177-impl-T-P6-214
claimed_at: 2026-12-25T14:14:12Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/unknown-field-by-key.test.ts"
  - "packages/front/test/fixtures/panic/keys.ts"
  - "packages/front/test/fixtures/unknown-field-by-key/**"
  - "packages/translate/test/unknown-field-by-key.test.ts"
  - "packages/translate/test/fixtures/unknown-field-by-key/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-214 — unknown field by a literal key

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf176-impl-T-P6-210: found by the probe of that task, with no `?.` in play unless said. Loud: a located refusal.

## Goal
A field declared `unknown` is typed by one rule, whether it is read `e.v`, `e?.v`, `e["v"]` or `e?.["v"]`.

## Why
```ts
interface R { readonly v: unknown }
function show(v: unknown): string { return typeof v === "string" ? v : typeof v }
export function read(e: R): string { return e["v"] !== undefined ? show(e["v"]) : "u" }
export function size(e: R): number { return Array.isArray(e["v"]) ? e["v"].length : 0 }
```
is refused (`read`: TSL-E500 "the `unknown` field `.v` read at `option` has no narrowing of the carrier"; `size`: TSL-E100). Written `e.v`, both are accepted. `lowerPropertyAccess` types the field with `unknownReadType` where `carrierField` holds; the literal key in `lowerElementAccess` (`recordElementKey`) takes the type of the checker, and `carrierFieldDeclared` is asked of a property access only.

## Read first
- `packages/front/src/lower/expr.ts`: `carrierField`, `carrierFieldDeclared`, `unknownReadType`, `lowerPropertyAccess`, `lowerElementAccess`

## Instructions
1. Red first: each spelling after `!== undefined`, `!== null` and `Array.isArray`, with no nil and under `?.`.
2. Lower the field read in one function for both spellings, not a second copy of the rule.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/unknown-field-by-key.test.ts packages/translate/test/unknown-field-by-key.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form of instruction 1 that is admitted
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The reads of a list and of a record field through `?.` (T-P6-210).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
