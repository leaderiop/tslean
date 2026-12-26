---
id: T-P6-247
title: "A field named by a number and read where a test narrowed it is emitted under a name that is no Lean identifier (`let 0_some_3 ← …`)"
phase: P6
lane: translate
status: in-progress
owner: wf183-impl-T-P6-247
claimed_at: 2026-12-26T05:32:11Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/lean-names.ts"
  - "packages/translate/src/unknown-match.ts"
  - "packages/translate/test/mutation-names-lean-names.test.ts"
  - "packages/translate/test/binder-of-a-number-field.test.ts"
  - "packages/translate/test/fixtures/binder-of-a-number-field/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-247 — the binder of a field named by a number

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf179-impl-T-P6-224: found by the probe of that task, older than it. Loud: Lean rejects the emitted file.

## Goal
Every name the emission binds is one Lean reads as an identifier, whatever the source name it is made from.

## Why
```ts
export const digit = (t: { readonly 0: string | undefined }): string => (t[0] !== undefined ? t[0] : "no")
export const uni = (t: { readonly "0": unknown }): string => (typeof t["0"] === "string" ? t["0"] : "no")
```
Both are extracted and emitted, and the module does not compile: `let 0_some_3 ← t.«0».getDM …` and `let 0_kind_7 ← …` give "unexpected character; expected decimal number". `bindMonadic` replaces every character outside `[a-zA-Z0-9_]` of the name it is given and writes the result as it is, so a field `a-b` is fine and a field `0` is not. The reads of the name are escaped (`pure «0_some_3»`), the binding is not.

## Read first
- `packages/translate/src/expr.ts`: `bindMonadic`, and its callers that build a base from a field name (`_some`, `_kind`)
- `packages/translate/src/lean-names.ts`: `mangleIdent`

## Instructions
1. Red first: both rows, a field `0` read through `?.`, an optional field `0?`, and a read by a key of a union of numbers (`t[k]` with `k: 0 | 1`, T-P6-224) after a test.
2. Fix the one place that makes the name, not the callers. Look for other places that build a binder from a source name.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/binder-of-a-number-field.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows through the real compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The names of the fields themselves, which are escaped.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
