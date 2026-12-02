---
id: T-P6-38
title: "Merged and redeclared module declarations give several outcome rows with one id; then assert outcome ids unique program-wide"
phase: P6
lane: front
status: review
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

- [x] `npx vitest run packages/front/test/merged-declaration-outcome.test.ts` → exit 0, and fails on main
- [x] the uniqueness check is mutation-killed (removing it fails a test)
- [x] `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, check-steps 71-census-freshness and 88 → pass
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Lowering namespaces, enums or destructuring (their own tasks).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · wf31-impl-T-P6-36 · created
- From T-P6-36 instruction 3: the program-wide outcome-id assertion is not safe to land until merged declarations give one row (probe above).

### 2026-12-02T03:10Z · wf34-impl-T-P6-38 · in-progress → review
- Did: `packages/front/src/lower/module.ts`. (1) `oneRowPerDeclaration` (called in `buildProgram` per module, AFTER `surfaceTypeRefusals`, which finds a row by its statement's exact span) gives one row per id. **Decided rule:** the status is the strongest part's (`refused` > `extracted` > `typeOnly` > `reexport`: refused when any part is refused); the codes are the union of the parts' codes (in order, each once); the span is the first part's (start, line, column) with `end` = the last part's end, so every part's diagnostic lies inside the row (the census's `ownerOf` attribution) and `module-init.ts` (which finds a statement's rows by its start) still finds the row at the first part. (2) The TSIR follows the row: a function/constant whose row is refused leaves its module with the externals only it used, and `closeOverRefusedDependencies` then refuses its users TSL-E217 (`export function f` + `export namespace f`: `v:#f` refused TSL-E242, not in the program, `useF` refused TSL-E217). (3) `assertUniqueOutcomeIds(outcomes)` (exported, internal error `the outcome id <id> names two rows (T-P6-38)`) runs once in `buildProgram` after every module is lowered and before `closeOverRefusedDependencies` (the first pass that finds a row by id); `extract.ts`'s `annotate` passes (`refuseAfterLowering`, the census, reports) all run after it. (4) **Deviation (local, keeps the Goal):** a re-export row (`export { a }`, `export * from`, `export default name`) is now named by its position, `v:<rel>#reexport@<line>:<column>`, instead of coalescing. Reason: every re-export of a module shared `v:<rel>#reexport`, which is also the id of a legal declaration named `reexport` (`export const reexport = 1; export { reexport as r }`); coalescing would have merged a declaration with re-exports, and it would have removed 105 rows from the generality census denominator (636 → 531, TSL-C3 4.09 % → 4.90 %, probed and reverted) — a measurement change near the H-15 hard gate that this task should not make. With positional ids no census count moves. Two module-level statements on one line (`v:<rel>#top-level@<line>`) are coalesced (one refused row per line; the id format is pinned by `packages/translate/test/module-statements.test.ts`, outside touches).
- Decision for class + interface (`export class C { x = 1 }` + `export interface C { y: number }`): the row `t:#C` is refused TSL-E121 (the class part). The type collection still maps the merged instance type `t:#C` (the interface's record) as a type of the program, as it maps any refused class's instance type (structurally); the row is about the declaration, the type about the values that have it. Documented on `oneRowPerDeclaration`.
- Fixture: `packages/front/test/fixtures/merged-declaration-outcome/` (`input.ts`: var twice, interface ×2, enum ×2, function+namespace, class+interface, namespace ×2 (values), namespace ×2 (types), two re-exports, two statements on one line, interface ×2 with an index signature (type-collection refusal at each part); `reexport.ts`: a constant named `reexport` beside two re-exports; `external.ts`: a merged function that alone calls `Math.hypot`). Touches amended (§6.3): `fixtures/README.md` (append-only provenance row).
- Acceptance:
  - `npx vitest run packages/front/test/merged-declaration-outcome.test.ts` → exit 0, 11 passed; on main (commit 357911bc, test before the implementation) → 8 failed / 1 passed (9 tests then).
  - uniqueness check mutation-killed: M1 (throw removed) → killed by "two rows with one id are an internal error naming the id"; M2 (call removed from `buildProgram`) → killed by "buildProgram runs the check … before any pass keys a table by id" (a source pin: no input reaches the throw now that the lowering gives one row per id, so the call cannot be killed by a fixture).
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 51 goldens byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 138 corpus files byte-identical.
  - check-step 71-census-freshness → exit 0 (qadi.json fresh, 49/986, qadi @ a3ac039a); check-step 88-census-generality-fresh → exit 0 (TSL-C3 26/636, 4.09 %, unchanged). No census file regenerated (instruction 4: no count moved).
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception (a)/(b): no scripts/, package.json, lockfile, lakefile, schema.ts or vitest.config change).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (ok); `node scripts/check-plan.mjs` → exit 0 (603 valid, warnings: stale trackers on the branch by design and the 3 pre-existing spec/README.md overlaps); generators `--check` as above.
- Pre-review gate: `npx vitest run packages/front` → exit 0, 111 files, 7372 tests passed (load ~26-33). Check-steps one module at a time: 71-census-freshness 0, 88-census-generality-fresh 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0. 75/76 not run: the Lean corpus and proofs are byte-identical (74), so their input does not change.
- Implementer mutations (each → killing test in merged-declaration-outcome.test.ts): M1 throw removed → "two rows with one id are an internal error"; M2 call removed → "buildProgram runs the check …"; M3 no coalescing → "no two outcome rows of the program share an id" (+5); M4 rank `extracted` before `refused` → "a merged declaration has one row …", "the TSIR follows the row …"; M5 span end = first part's → "a merged row spans its parts …"; M6 refused values kept in the TSIR → "the TSIR follows the row …", "a refused merged function takes the external …"; M7 externals not pruned → "a refused merged function takes the external only it calls out of its module"; M8 re-export id without position → "a re-export is named by its position …"; M9 codes of the first part only → "a merged declaration has one row …"; M10 coalescing before `surfaceTypeRefusals` → "a merged declaration has one row …" (J stays typeOnly), "a merged row spans its parts …". 10/10 killed, no survivors.
- `git diff --stat main...HEAD`: 8 files, all inside touches (task file, fixtures/README.md, module.ts, the test and its fixture); no tracker edits on the branch.
- Open: `scripts/tsl-census-e2e.mjs` line ~103 has a comment saying re-exports share the id `v:<m>#reexport` (now false; outside touches, comment only), and `.reports/tsl/census/qadi-e2e.json` (not gated, regenerated only by `tsl-census.mjs --e2e`) carries old `#reexport` ids until its next regeneration. Neither is a gate.
