---
id: T-P6-254
title: "A record field named like a constant Lean derives (`rec`, `casesOn`) is declared twice: Lean rejects the module"
phase: P6
lane: translate
status: in-progress
owner: wf188-impl-T-P6-254
claimed_at: 2026-12-26T07:16Z
size: S
priority: normal
depends_on: [T-P6-240, T-P6-242, T-P6-225, T-P6-234]
human_gate: null
touches:
  - "packages/translate/src/names.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/unions.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/print.ts"
  - "packages/translate/src/leandoc.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/derived-field-names.test.ts"
  - "packages/cli/test/drt-derived-field-names.test.ts"
  - "packages/translate/test/fixtures/derived-field-names/**"
  - "packages/translate/test/field-name-capture.test.ts"
  - "packages/translate/test/fixtures/field-name-capture/recursive.ts"
  - "packages/translate/test/support/core-heads.ts"
  - "packages/translate/test/union-helper-names.test.ts"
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

### 2026-12-26T04:58Z · wf185-impl-T-P6-254 · todo → todo (plan note: not claimed, a complete draft waits)
- Not claimable for 2 h (from 02:55Z): `effect.ts` and the hub `expr.ts` held by T-P6-225, `convert.ts`, `stmt.ts` and the hub by T-P6-234; the hub was 2/2. Each of these files spells a field, so the task cannot be done without them. Both are in `depends_on` now, and `touches` lists the files of the draft (`type-decls.ts` is not one: `shapes.ts` writes its fields since T-P6-242).
- **The draft** is `/home/yopu/.local/state/tslean-drafts/T-P6-254/T-P6-254-draft.patch` (base 75f69f2ea, `git apply --3way`), its mutants `mut.py` beside it. NOT merged, NOT reviewed. A trial merge with T-P6-225 at 222d328e2 and with T-P6-234 at bc1e09fcb, and applying it to `main` at 632fdcf14 (T-P6-215 merged), conflict only in `fixtures/README.md` (append-only). Neither branch adds a place that spells a field.
- **Rule.** `names.ts#projName` is the one spelling of a field. It depends on the name alone, because a place that reads a field does not always know its record. A name Lean declares with a structure, its constructor `mk`, or `_root_`, with any number of `'` after it, gets one more `'`: two fields never get one spelling. The list of derived names moved from `unions.ts` to `names.ts`, one list for tags and fields. `print.ts` spelled a projection too (not in the task's list), and gave a field `"«rec»"` another name than its structure did; it asks `projName` now.
- **The case T-P6-242 left** is covered: `_root_` is spelled apart, so nothing captures the prefix, and the field named like the root namespace is declared last. The own-name references of `types.ts` and the exception in `core-heads.ts` that T-P6-242 needed for them are removed, since nothing reaches them.
- Run on the draft:
  - `npx vitest run packages/translate/test/derived-field-names.test.ts packages/translate/test/field-name-capture.test.ts packages/translate/test/union-helper-names.test.ts` on 75f69f2ea → exit 0, 14 passed. The first runs each exported function of the fixture (one is reached through its caller) in Node and in the compiled oracle with `runDrt`, ports and codecs included, and reads the derived names from Lean's environment. Red with the spelling of `main` in `projName`: 101 Lean errors
  - 96 affected test files (all `mutation-*`, `effect*`, `oracle*` of `packages/translate`, and those that name a structure, a codec or a spelling), before the rebase from af8113fb4 to 75f69f2ea → exit 0, 2354 passed
  - `pnpm typecheck:packages`, `gen-corpus-lean.mjs --check` (corpus text unchanged), `gen-loop-examples.mjs --check`, `check-front-hygiene` on 75f69f2ea → exit 0
- Mutants, 49 by hand: 48 killed, 20 of the rule, of the list and of the order of the fields, 28 of the 29 places that call `projName`. The survivor is equivalent: the constant `projName("_tag")` in `expr.ts` is `_tag` either way.
- Filed from its probes: T-P6-276 (a local named `rec`), T-P6-277 (the DRT gate samples an explicit `undefined` a type does not allow).
- Left for the claim: the rebase, `rg mangleIdent packages/translate/src` for a new place that spells a field, the affected files again, the check-steps and the source guards. None of the last two was run.
