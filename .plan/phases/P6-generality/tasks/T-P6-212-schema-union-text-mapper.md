---
id: T-P6-212
title: "The text of an Effect Schema constant types an alias, and a union member that shares its name: a member `A` is extracted with the tag and the fields of `const A = Schema.Struct(…)`"
phase: P6
lane: front
status: in-progress
owner: wf189-impl-T-P6-212
claimed_at: 2026-12-26T11:56Z
size: S
priority: critical-path
depends_on: [T-P6-154, T-P6-206, T-P6-208, T-P6-215, T-P6-237]
human_gate: null
touches:
  - "packages/front/src/types/schema.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/context.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "stryker.config.skip.json"
  - "packages/front/src/lower/literal-text.ts"
  - "packages/front/test/schema-union-text-mapper.test.ts"
  - "packages/front/test/fixtures/schema-union-text-mapper/**"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/checker-string-fidelity.test.ts"
  - "packages/front/test/fixtures/checker-string-fidelity/schema.ts"
  - "packages/front/test/union-capability.test.ts"
  - "packages/front/test/fixtures/union-capability/schema.ts"
  - "fixtures/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-414                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-212 — the text mapper of a Schema union

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf171-impl-T-P6-154`. Extended 2026-12-26 by `wf180-impl-T-P6-212`: the first reading ("no wrong translation: code that nothing reaches") was wrong, see *Measured*.

## Goal
The type of a Schema constant is the one the checker gives it, at an alias as at a value. No type is read from the text of an initializer.

## Why
Since T-P6-154 `type V = typeof V.Type` is mapped by the members the checker gives the type. `mapSchemaUnionMembers` (`packages/front/src/types/schema.ts`), which reads the members from the initializer's text, is asked only when the checker gives no union of object types. With a trace in it, no TSIR golden, no test over a fixture with a `Schema.Union` and no front `schema*` test calls it (2026-12-25, `packages/front` and `packages/translate`).

### Measured (2026-12-26, `main` 234965b82)
- **A silent wrong type.** `schemaMemberShape` (`types/schema.ts`, asked by `mapDiscriminatedUnion`) reads a union member from the constant of the member's NAME:
  ```ts
  export interface A { readonly n: number }
  export const A = Schema.Struct({ _tag: Schema.Literal("a"), n: Schema.String })
  export interface B { readonly _tag: "b"; readonly s: string }
  export type U = A | B
  ```
  `U` is extracted tagged by `_tag`, its member `A` with the tag `"a"`, which no value of it has, and `n: string`.
- `mapSchemaUnionMembers` is reached: a `Schema.Union` of primitives, literals, one member, nested primitives or with a nil refuses its alias `TSL-E103` while a value of the type maps. Of one struct it declares a union that the value does not have.
- `mapSchemaTypeText` answers other than the checker too: an array is not `readonly`, a field named `toString` is not refused (`TSL-E310` at a value), a program's own object named `Schema` is taken for Effect's.
- `isUnionAliasTarget` reads the text as well, so the variant of a union declared LATER is not found through a generic instance, `Exclude`, `(typeof S)["Type"]` or `typeof o.S.Type`: the field gets a second record (T-P2-77).
- With all three mappers off, no TSIR, outcome or diagnostic code of 529 fixture projects changes, except `union-capability/schema.ts`, whose `import { Schema } from "effect/Schema"` does not type-check.

## Read first
- `mapAliasTargetNode` (`TypeQuery` case) in `packages/front/src/types/naming.ts`, `mapSchemaUnionMembers` in `packages/front/src/types/schema.ts`, `isUnionAliasTarget` in `packages/front/src/types/collect.ts`

## Instructions
1. Look for a type that reaches it: a `Schema.Union` of one member, of primitives, of literals, of nested unions and with transformations. For each, compare its answer with the one the checker path gives the type of a value.
2. The same argument holds for every path of `types/schema.ts`: delete the file, the `TypeQuery` case of `mapAliasTargetNode` (its last lines map any node by its checker type), the second tag scan of `mapDiscriminatedUnion` and `cookQuotedLiteral`.
3. Ask the checker whether an alias names a union of objects (`isUnionAliasTarget`).
4. `lower-panic.test.ts`: move the entries of the tag scan, and drop those of the deleted reads.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/schema-union-text-mapper.test.ts` → exit 0: each form of step 1 at its alias and at a value; the example of *Measured*; the later union through each spelling of its alias
- [ ] `npx vitest run packages/front/test/lower-panic.test.ts` → exit 0
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [ ] Hand-applied mutants of what stays are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The Schema reading of a boundary's input domain.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T06:35Z · wf186-impl-T-P6-212 · todo, not claimed (waits on T-P6-208)
- Did: waited two hours for T-P6-208, which holds `types/{map-type,collect,naming,structural}.ts`; its review of 06:33Z asked for changes in the same functions. The draft is rebased on its commit 75ba6e503: `/home/yopu/.local/state/tslean-drafts/T-P6-212/on-208.patch` (code and tests), `spec-T-P6-212.py <root> <CCR>` (EL-COMP-018 1.14, the Change History and the provenance row), `mutants-T-P6-212.py`, `affected-tests.sh`, `claim.sh`.
- Measured on that tree: `schema-union-text-mapper.test.ts` 16 passed; `lower-panic.test.ts` 150 passed; 25 affected files, 293 tests passed; `pnpm typecheck:packages` exit 0. The qadi census is the one of T-P6-208 alone, so `qadi.json` needs no place in `touches`. Both differ from the committed file by one code (`DecisionLog.ts#presented`, `TSL-E102` to `TSL-E310`); step 71 was red on T-P6-208's commit 4e0f7c838 for it.
- Mutants on that tree: 13 of 14 killed. The survivor, `=== name` to `!== undefined` in `declaresUnion`, is equivalent there: only the alias that declares a union is ever asked for.
- Changed from the first draft: `isObjectUnionTarget` is `declaresUnion`, on the rule of T-P6-208 (the alias that declares the union). New fixture `same-shape.ts`: without it a mutant of that rule survived, because the second pass of T-P6-208 hides the order.
- Open: T-P6-288, filed (the outcome of a constant is told by the spelling `Schema.`).
- Next: when T-P6-208 is done, apply the patch with `git apply --3way`, check whether the fix of its F2 still needs `pendingUnionAliases` (delete `declaresUnion` with it if not), and run the mutants again.
