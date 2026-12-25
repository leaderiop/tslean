---
id: T-P6-242
title: "A field named like a type the emission writes (`Option`, `List`, `Bool`, `TsLean`) captures it in the structure that declares the field: Lean rejects the module"
phase: P6
lane: translate
status: in-progress
owner: wf185-impl-T-P6-242
claimed_at: 2026-12-25T23:39Z
size: S
priority: normal
depends_on: [T-P6-211]
human_gate: null
touches:
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/test/field-name-capture.test.ts"
  - "packages/translate/test/support/core-heads.ts"
  - "packages/translate/test/fixtures/field-name-capture/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-242 — a field that captures the type of the next field

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf176-rev-T-P6-211, from a probe of the review of T-P6-211. Older than that task. Loud in every probe: Lean rejects the module.

## Goal
A record may have a field of any name: the fields after it keep their types.

## Why
```ts
export interface R { readonly Option: number; readonly z?: string }
```

is emitted as a `structure` with `Option : TsLean.JsNum`, then `z : (Option TsLean.JsString)`. A field of a Lean structure is a local name in the types of the fields after it, so `Option` there is the number: "Function expected at Option". Measured with the same result: `List` before an array, `Bool` before a boolean, `Int` before a bigint, `TsLean` before any library type, and a recursive record, whose structure is in the module file and not in `Shapes.lean`. `Empty` and `_root_` with a string field after them were accepted. Not measured: `Unit` before an `undefined`, `TsLeanCorpus` as the only fault.

The cause is not T-P6-211's: there a declaration of an enclosing namespace captures the name, and renaming that declaration (`EMITTER_VOCABULARY`) is the fix. A field's name is what the codec, the projections and the literals write.

## Read first
- `packages/translate/src/shapes.ts` (`shapeOfRecord`) and `packages/translate/src/type-decls.ts` (`structureLines`): the two places a structure is written
- `packages/translate/src/unions.ts`: how a constructor of that name is kept from capturing (`_root_.Option`)
- `packages/translate/src/lean-names.ts`: `EMITTER_VOCABULARY`

## Instructions
1. Red first: each name of the vocabulary as a field, before a field whose type writes it, in a shape and in a recursive record; the names that are not capturable too.
2. One rule for both places. A type written from `_root_` cannot be captured by a field (a field named `_root_` apart: say what happens with it). Write it so only where a field of the structure has the name, or the corpus text changes and D-22 M1 to M5 apply.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/field-name-capture.test.ts` → exit 0, red before the fix, with rows that run in Node and in Lean
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A declaration of a module that captures a core name (T-P6-211).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
