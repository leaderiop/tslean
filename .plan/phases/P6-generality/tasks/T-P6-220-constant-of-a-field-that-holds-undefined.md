---
id: T-P6-220
title: "A constant whose initialiser reads an `unknown` field that holds `undefined` is refused TSL-E502 as an absent field"
phase: P6
lane: translate
status: in-progress
owner: wf177-impl-T-P6-220
claimed_at: 2026-12-25T14:41Z
size: M
priority: normal
depends_on: [T-P6-204]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/constant-undefined-field.test.ts"
  - "packages/translate/test/unknown-inside-literals.test.ts"
  - "packages/translate/test/fixtures/constant-undefined-field/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-220 — constant of a field that holds undefined

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf173-impl-T-P6-204, from its probes. Loud, never a wrong value.

## Goal
The run of a constant's initialiser reads a field that is present with the value `undefined` as `undefined`.

## Why
```ts
function show(v: unknown): string { return v === undefined ? "undefined" : typeof v }
function box(b: { readonly v: unknown }): string { return show(b.v) }
export const A = box({ v: undefined })   // TSL-E502: reading the absent field `.v` leaves the verified model
```

The emitted `box` gives Node's value when it is called. The run looks the field up and takes the value `undefined` for a missing key, unless the type of the read is an option or a nil; `unknown` holds `undefined` too.

## Read first
- `packages/translate/src/model-run.ts`: the `field` case (`reading the absent field`)

## Instructions
1. Red first: the constant above, a field of a nested record, and a field typed `T | undefined`.
2. Ask whether the record has the key, not whether its value is `undefined`. A key that is not there stays a failure.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/constant-undefined-field.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form that is admitted
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A key that the object does not have.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
