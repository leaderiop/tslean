---
id: T-P6-38
title: "Merged and redeclared module declarations give several outcome rows with one id; then assert outcome ids unique program-wide"
phase: P6
lane: front
status: in-progress
owner: wf34-impl-T-P6-38
claimed_at: 2026-12-02T01:41:40Z
size: M
priority: normal
depends_on: [T-P6-36]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/merged-declaration-outcome.test.ts"
  - "packages/front/test/fixtures/merged-declaration-outcome/**"
  - "fixtures/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
---

# T-P6-38 — one outcome row per declaration id, asserted program-wide

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Found by:** T-P6-36's implementer (wf31, 2026-12-01), instruction 3 of T-P6-36; filed per PROTOCOL §6 step 5.

## Goal

No two outcome rows of one program share a `DeclId`, for every input TypeScript accepts, and extraction checks it (an internal error otherwise). T-P6-36 removed the `v:<rel>#anonymous` collision of destructuring declarations; this task removes the remaining sources and lands the program-wide assertion T-P6-36 instruction 3 asked for.

## Why

`lowerModuleDeclarations` (`packages/front/src/lower/module.ts`) emits one outcome row per top-level statement (per declarator for a variable statement). TypeScript merges several statements into one declaration, so legal code gives several rows with one id. Probe on `main` 7aa4413e (extractProgram on a one-file project):

```ts
var v = 1; var v = 2                         // v:<rel>#v  refused TSL-E231, twice
export interface I { p: number }
export interface I { q: number }             // t:<rel>#I  typeOnly, twice
export enum E { A = 0 }
export enum E { B = 1 }                      // t:<rel>#E  refused TSL-E114, twice
export function f(n: number): number { return n }
export namespace f { export const k = 1 }    // v:<rel>#f  extracted AND refused TSL-E242
```

The last case is the worst: one id is both `extracted` and `refused`, and `closeOverRefusedDependencies` / `refuseAfterLowering` (`outcomes.findIndex((o) => o.decl === …)`) act on whichever row comes first. A program-wide internal-error assertion today would fire on all four (valid TypeScript), which is why T-P6-36 did not land it.

## Read first

- `packages/front/src/lower/module.ts`: `lowerModuleDeclarations`, `lowerTopLevel`, `lowerAmbient`, `lowerTypeOnly`, `closeOverRefusedDependencies`, `refuseAfterLowering`.
- `packages/front/src/extract.ts` `assertUniqueDeclIds` (T-P6-35: TSIR declaration ids; reuse its shape).
- T-P6-36 (handoff log): the destructuring id `v:<rel>#{a,b}@<line>:<column>`.

## Instructions

1. Test first: a fixture with each case above (var redeclaration, interface merging, enum merging, function + namespace, class + interface); assert one outcome row per id and the status a merged declaration should have (decide and document: e.g. refused if any part is refused, the union of codes, the span of the first statement).
2. Coalesce the rows of one merged declaration into one row in `lowerModuleDeclarations` (or refuse the merge, with a located diagnostic, where the model cannot represent it). Keep the TSIR consistent with the row (an `extracted` row's declaration is in the program; a `refused` one is not).
3. Add the program-wide check that outcome ids are unique (internal error otherwise), at the end of extraction, before any pass keys a table by id.
4. Regenerate the census files (`.reports/tsl/census/qadi.json`, the generality census) if a count moves, with the reason; amend touches per §6.3.

## Acceptance criteria

- [ ] `npx vitest run packages/front/test/merged-declaration-outcome.test.ts` → exit 0, and fails on main
- [ ] the uniqueness check is mutation-killed (removing it fails a test)
- [ ] `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, check-steps 71-census-freshness and 88 → pass
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Lowering namespaces, enums or destructuring (their own tasks).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · wf31-impl-T-P6-36 · created
- From T-P6-36 instruction 3: the program-wide outcome-id assertion is not safe to land until merged declarations give one row (probe above).
