---
id: T-P6-226
title: "A union written in place in a field of an alias is declared under the field's name, and takes the declaration of an alias or of another field with that name"
phase: P6
lane: front
status: in-progress
owner: wf180-impl-T-P6-226
claimed_at: 2026-12-26T02:11Z
size: S
priority: normal
depends_on: [T-P6-154]
human_gate: null
touches:
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/test/field-named-union.test.ts"
  - "packages/front/test/fixtures/field-named-union/**"
  - "packages/front/test/generic-nil-alias.test.ts"
  - "packages/translate/test/field-named-union.test.ts"
  - "packages/translate/test/fixtures/field-named-union/**"
  - "fixtures/README.md"
  - "spec/README.md"
  - "spec/components/009-discriminated-unions.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-402                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-226 — a union declared under the name of a field

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf171-rev-T-P6-154`, which met it in a probe of the review. It is older than T-P6-154 (the same TSIR on `main` 49d5dcb4b). In every probe it is loud: the emitted Lean does not elaborate, or the translator refuses a caller `TSL-E512`.

## Goal
A union that no alias of the module declares has a structural name, wherever it is written.

## Why
```ts
export type R = { readonly k: "x"; readonly n: number } | { readonly k: "y" }
export type S = { readonly R: { readonly k: "p" } | { readonly k: "q" } }
export const r = (x: R): number => (x.k === "y" ? 0 : x.n)
```

`mapAliasTargetNode` maps the field `R` of the type literal `S` with the field's name as the name hint of its union, and a hinted union is registered under `t:<file>#<hint>` with no look at what is there. So the union `p | q` replaces the declaration of the alias `R`, whose readers are then emitted over the wrong type ("The environment does not contain `Union_R.n`"). Two aliases with a field of the same name and other members meet in the same way: `type A = { body: P1 | Q }`, `type B = { body: P2 | Q }` give one declaration `body`, the last one mapped.

A name hint is a declaration's name only for the statement of the alias that declares the union (`declares` in `mapAliasTargetNode`, T-P6-154).

## Read first
- `mapAliasTargetNode` (`TypeLiteral` case) in `packages/front/src/types/naming.ts`; `unionIdentity`, `variantRecordIdentity` and `mapDiscriminatedUnion` in `packages/front/src/types/map-type.ts`

## Instructions
1. Record the failure red: the example in both orders of the two aliases, a recursive `R` that holds a value of `S`, two aliases with a field of one name, a field named as an interface or an enum of the module, and the field nested in another type literal.
2. Give a union that no alias declares its structural identity in these positions too. Check what else reads a hint that is no alias's name (`mapConditional`, `mapSchemaUnionMembers`, the last lines of `mapAliasTargetNode`).
3. The names in the goldens may change: list the regenerated files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/field-named-union.test.ts packages/translate/test/field-named-union.test.ts` → exit 0, red before the fix: the TSIR declarations, and Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The text mapper of a Schema union (T-P6-212).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
