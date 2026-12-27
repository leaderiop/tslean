---
id: T-P6-279
title: "A member of a union that no alias of the module declares (written in place, or imported) has one record before the union is first read and another after: Lean rejects the module"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-27
size: S
priority: normal
depends_on: [T-P6-208, T-P6-212]
human_gate: null
touches:
  - "packages/front/src/types/program-unions.ts"
  - "packages/front/src/types/context.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/translate/src/expr/narrowing.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/unions.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/src/model-run/places.ts"
  - "packages/front/test/member-of-an-undeclared-union.test.ts"
  - "packages/front/test/support/extracted-types.ts"
  - "packages/front/test/generic-union-mapped-once.test.ts"
  - "packages/front/test/result-annotated-variant.test.ts"
  - "packages/front/test/type-parameters-in-bodies.test.ts"
  - "packages/translate/test/member-of-an-undeclared-union.test.ts"
  - "packages/translate/test/fixtures/member-of-an-undeclared-union/**"
  - "packages/translate/test/support/runs-as-node.ts"
  - "packages/translate/test/alias-variant-order.test.ts"
  - "packages/translate/test/record-claimed-as-text.test.ts"
  - "packages/translate/test/unnamed-union-across-modules.test.ts"
  - "packages/translate/test/fixtures/text-cast-to-a-tag/no-union.ts"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free-guard.test.ts"
  - "vitest.config.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "fixtures/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-425
---

# T-P6-279 — a member of a union that no alias declares

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf180-impl-T-P6-208, from its probes. Loud: the whole module fails in Lean.

## Goal
A type is at one record in a module, also when it is a member of a union the module does not declare.

## Why
```ts
type A = { readonly k: "a"; readonly n: number }
export function mk(n: number): A { return { k: "a", n } }
export function before(x: A): number { return x.n }
export function f(n: number): A | { readonly k: "b" } { return mk(n) }
export function after(x: A): number { return x.n }
```
`mk` and `before` are at the record that holds the tag (`RecordKN-…`), and `after` is at the variant of the union of `f` (`RecordA-…`): "Application type mismatch" in `f`. A union of a type literal's field (`type H = { u: A | B }`) is mapped by the collection, so there both are the variant. The same happens in a module that imports `UA` and `UU` from another: `function mine(n: number): UA` is at `RecordKN-…`, and `function asUnion(n: number): UU { return mine(n) }` at the variant.

T-P6-208 decides the record of a member from the unions the module declares, and settles a type matched by its fields by a second pass of the collection. Neither knows a union that the lowering meets first.

## Read first
- `packages/front/src/types/map-type.ts`: `declaredVariantOf`; `packages/front/src/types/structural.ts`: `unsettledRecords`
- `packages/front/src/types/collect.ts`: `collectTypeDecls`, the loop
- `packages/front/src/lower/module.ts`: which types a module's signatures and bodies name

## Instructions
1. Red first: the functions above in both orders, a union in a parameter, a body, a constant and a call's result; an imported member with its union, and without it.
2. The record must not depend on the order of the functions. Find what the module's unions are before its first function is lowered, or settle the module as the collection is settled. Do not add a conversion that hides two records of one type.
3. List every golden that changes, with the reason.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/member-of-an-undeclared-union.test.ts packages/translate/test/member-of-an-undeclared-union.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A union an alias of the module declares (T-P6-208).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T00:57Z · orchestrator · plan amendment (PROTOCOL §6.3)
- `touches` −= `packages/front/test/lower-panic.test.ts`, `packages/front/test/panic-survivors.test.ts`, `packages/front/test/support/lower-panic-sweep.ts` for now, so that the split T-P6-361 can claim: 33 tasks wait for it. The owner goes on working on these files in its own worktree. When T-P6-361 is claimed, it adds the files it really changed back, shared by this decision: the split only renames the paths of the sites, this task changes other lines. Who merges second rebases.

### 2026-12-27T02:50Z · obj-O1-277 · plan amendment (PROTOCOL §6.3)
- `touches` −= `packages/front/src/types/map-type.ts`, `packages/front/src/types/naming.ts`, `packages/front/src/types/structural.ts`, `packages/front/test/support/lower-panic-sweep.ts` for now, by a decision of the orchestrator: T-P6-277 goes first and this task rebases over it. `obj-O5` goes on in its own worktree and adds the files back as shared after the claim of T-P6-277.
