---
id: T-P6-254
title: "A record field named like a constant Lean derives (`rec`, `casesOn`) is declared twice: Lean rejects the module"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-240, T-P6-242]
human_gate: null
touches:
  - "packages/translate/src/names.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/src/unions.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/derived-field-names.test.ts"
  - "packages/translate/test/fixtures/derived-field-names/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-254 — a record field that has the name of a derived constant

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf183-rev-T-P6-240, from a probe of the review of T-P6-240. Older than that task. Loud: Lean rejects the module.

## Goal
A field of a record may have any name a JavaScript property can have.

## Why
```ts
export interface R { readonly rec: number; readonly w: number }
export const get = (r: R): number => r.rec
export interface S { readonly casesOn: number; readonly w: number }
export const gets = (r: S): number => r.casesOn
```

Lean declares `R.rec`, `R.casesOn` and others with each structure `R`, so the projection of the field is a second declaration: "(kernel) constant has already been declared 'TsLeanCorpus.Shapes.Shape_rec_w_8e5071f4.rec'". Every declaration that reads the record is then lost. It is measured for a shape structure (the module above), and for `Record_Port.rec` (a port with an operation `rec`).

The tags of a union have this rule since T-P2-93: `unions.ts#isLeanDerivedName`. A field has none.

**Added 2026-12-26 by wf185-impl-T-P6-242.** One case of T-P6-242 is left, and it needs a field to be spelled apart, which is this task. A record that has a field named like the root namespace (`TsLeanCorpus`), one named like its own Lean type (`Record_Knot`), and one named `_root_` whose type mentions the record (`_root_: readonly Knot[]`) is still rejected by Lean, loudly: the type of the last of these fields cannot be written, because `_root_` does not reach a type that is being declared. No order of the fields and no other spelling of the type covers every such record. Since T-P6-242 the fields of a structure are written in one place, `shapes.ts#structureFields`.

## Read first
- `packages/translate/src/unions.ts`: `LEAN_DERIVED`, `isLeanDerivedName`, `unionSpelling`
- `packages/translate/src/names.ts`: `mangleIdent`; who spells a field: `shapes.ts`, `type-decls.ts`, `projName` (written in `convert.ts` and again in `expr.ts`), and every other use of `mangleIdent` for a field (`codec.ts`, `oracle.ts`, `effect.ts`, `stmt.ts`, `backward-mode.ts`)
- T-P6-245: the names Lean adds for a `deriving` clause

## Instructions
1. Red first: a field with each name Lean declares under a structure (read them from the environment: the recursors, `mk`, `ctorIdx`, `noConfusion`, `toCtorIdx`, the ones of a recursive structure), in a shape, in a named record, in a variant of a union and in a port; read, written by an update, built, converted, encoded and decoded.
2. One owner for the spelling of a field, which every place that writes one asks. The list of derived names has one home, tested against Lean; two fields of one record never get one spelling.
3. Narrow or widen `touches` at the claim to the files that spell a field.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/derived-field-names.test.ts` → exit 0, red before the fix, with rows that run in Node and in Lean
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The constructors of a union (T-P2-93) and the declarations of a module (T-P6-245).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
