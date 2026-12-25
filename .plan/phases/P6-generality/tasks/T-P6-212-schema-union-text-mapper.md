---
id: T-P6-212
title: "The text mapper of an Effect `Schema.Union` constant (`mapSchemaUnionMembers`) is no longer reached: delete it, or name the type that needs it"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-154]
human_gate: null
touches:
  - "packages/front/src/types/schema.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/test/schema-union-text-mapper.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "spec/components/009-discriminated-unions.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-212 — the text mapper of a Schema union

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf171-impl-T-P6-154`. No wrong translation: code that nothing reaches.

## Goal
One path maps the type of a `Schema.Union` constant.

## Why
Since T-P6-154 `type V = typeof V.Type` is mapped by the members the checker gives the type. `mapSchemaUnionMembers` (`packages/front/src/types/schema.ts`), which reads the members from the initializer's text, is asked only when the checker gives no union of object types. With a trace in it, no TSIR golden, no test over a fixture with a `Schema.Union` and no front `schema*` test calls it (2026-12-25, `packages/front` and `packages/translate`).

## Read first
- `mapAliasTargetNode` (`TypeQuery` case) in `packages/front/src/types/naming.ts`, `mapSchemaUnionMembers` in `packages/front/src/types/schema.ts`, `isUnionAliasTarget` in `packages/front/src/types/collect.ts`

## Instructions
1. Look for a type that reaches it: a `Schema.Union` of one member, of primitives, of literals, of nested unions and with transformations. For each, compare its answer with the one the checker path gives the type of a value.
2. If none needs it, delete it with the branches that only it uses (PROTOCOL §7 (c)). Otherwise keep it for the named type, with a test. `mapSchemaTypeText`, for a `Schema.Struct` constant, is another path and stays unless the same argument holds for it.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/schema-union-text-mapper.test.ts` → exit 0: each form of step 1 at its alias and at a value
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [ ] Hand-applied mutants of what stays are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The Schema reading of a boundary's input domain.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
