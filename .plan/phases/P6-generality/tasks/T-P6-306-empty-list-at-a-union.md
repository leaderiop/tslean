---
id: T-P6-306
title: "`[]` at a place typed `string | string[]` is typed as the union: Lean rejects the module, or it is refused TSL-E512 in an arm"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-27T17:38Z
size: S
priority: normal
depends_on: [T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/expr/demanded-type.ts"
  - "packages/front/src/lower/expr/array.ts"
  - "packages/translate/test/empty-list-at-a-union.test.ts"
  - "packages/translate/test/fixtures/empty-list-at-a-union/**"
  - "fixtures/README.md"
  - "packages/front/test/ownership-exact.test.ts"
  - "spec/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "vitest.config.ts"
  - "packages/translate/test/recorded/**"
  - "spec/changes/CCR-EL-451.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-451
---

# T-P6-306 — an empty list at a union that holds a list

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf190-impl-T-P6-275, from the fixture of T-P6-275. The same on `main` at 94e904bef.

## Goal
`[]` is the empty list of the list member of the union its place is typed by.

## Why
```ts
export function a(): string | string[] { return [] }
export function b(): string | string[] { const x: string | string[] = []; return x }
export function c(): number { return f([]) }
function f(x: string | string[]): number { return x.length }
export function d(c: boolean): string | string[] { return c ? [] : ["b"] }
export function e(x: string[] | undefined): string | string[] { return x ?? [] }
```
`a`, `b` and `c` are emitted as `(TsLean.List.ofArray [] : Sum_StringOrArray)`, which Lean rejects (a type mismatch), so the module fails. `d` and `e` are refused `TSL-E512`, "StringOrArray → str[] has no conversion". `return ["a"]` is right.

`[]` has the checker's type `never[]`, so `lowerArrayLiteral` types it by its context, and `literalListContext` gives the context back when it is a union: the literal is recorded at the union itself.

Since T-P6-326 a union that also writes the empty tuple (`(): string | string[] | [] => []`) is typed as `string | string[]`, where it was refused `TSL-E103`: the same defect, and a row of this task.

## Read first
- `packages/front/src/lower/expr.ts`: `lowerArrayLiteral`, `builtTypeAt`, `literalListContext`

## Instructions
1. Red first, against Node: each form above, a member of a record literal, an argument, and the union with `undefined` and `null`.
2. The context of a list literal is the list member of a union of kinds, as it is already the list inside an option. A context with no list is no context.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/empty-list-at-a-union.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A union of two lists.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/demanded-type.ts`, `expr/array.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
