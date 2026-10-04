---
id: T-FLOW-01
title: "Move the total TSIR walker and the position tables into @ts-lean/tsir"
phase: FLOW
lane: front
status: done
owner: claude-impl-flow01
claimed_at: 2026-10-04T02:30Z
size: S
priority: normal
depends_on: [T-BUG-05, T-BUG-06, T-P2-56]
human_gate: null
touches:
  - "packages/tsir/src/walk.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/test/walk.test.ts"
  - "packages/tsir/test/walk-guard.test.ts"
  - "packages/tsir/test/support/positions.ts"
  - "packages/front/src/tsir-walk.ts"
  - "packages/front/src/tsir-scope.ts"
  - "packages/front/src/throws.ts"
  - "packages/front/src/effects.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/integrate.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/ownership/params.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/gen.ts"
  - "packages/front/test/tsir-walk.test.ts"
  - "packages/front/test/tsir-walk-guard.test.ts"
  - "packages/front/test/support/tsir-positions.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/effects-trust.test.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/translate/test/widening-flows.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02, D-10]
findings: [C01.3]
fulfils: []
relates: []
---

# T-FLOW-01 — Move the total TSIR walker and the position tables into @ts-lean/tsir

## Goal
`tsir-walk.ts` becomes `packages/tsir/src/walk.ts`, and the position tables become `packages/tsir/test/support/positions.ts`. Every importer moves, and the walk tests and the source guard (now over `packages/*/src`) move with them. No behaviour change: `pnpm check` is green and goldens and corpus are byte-identical.

## Why
The walker is the only total, compile-time-checked traversal of TSIR (T-P0-33, T-P0-38). It lives in `@ts-lean/front`, so the translator and the SMT encoder cannot use it (ADR-EL-004: `translate → tsir` only, `smt → tsir, z3-solver`). They re-walk TSIR with untyped `Object.values` recursion instead: `translate/src/funs.ts:72` `collectCallees`, `emit.ts:253` `moduleDependencies`, `oracle.ts:352` `scanBody` (C02.1). The same happens for flow positions (C01.3): the table that FLOW-02 turns into the flow-role table must sit where every consumer can read it.

This task is the pure move that D-02 Decision 1 prescribes. It is the first step of the migration path and must not change any output.

## Findings addressed
- **C01.3** (part): the total walker and its field-classification tables become shared `@ts-lean/tsir` code. The flow-role half of C01.3 closes in T-FLOW-02.

## Decision
- **D-02 Decision 1:** `packages/front/src/tsir-walk.ts` → `packages/tsir/src/walk.ts`, exported from `@ts-lean/tsir`. `front/test/support/tsir-positions.ts` → `packages/tsir/test/support/positions.ts`. The guard scans `packages/*/src`.
- **D-10 §2:** `walk.ts` is owned by T-FLOW-01, then T-FLOW-02, and may import only `schema` (and, after FLOW-02, `flows`). The export block of `packages/tsir/src/index.ts` is append-only (one `export * from "./walk.ts"` line).
- **D-10 §7:** on `ownership/exact.ts`, `local.ts`, `params.ts`, `effects.ts`, `integrate.ts`, `throws.ts`, `receiver-mutation.ts`, `lower/module.ts`, this task comes right after T-BUG-05/T-BUG-06 and before every SRC, CHK, BLT and later FLOW task.

## Read first
- `packages/front/src/tsir-walk.ts` (all 268 lines): the header comment, `STMT_FIELDS`/`EXPR_FIELDS`/`PLACE_FIELDS`/`SOURCE_FIELDS`/`ITEM_FIELDS`/`SWITCH_CASE_FIELDS`/`EXPR_FIELD_FIELDS`, `placeExprs`, `stmtParts`, `exprParts`, `walkStmts`, `walkExpr`.
- `packages/front/test/tsir-walk.test.ts`:
  - describes "thrown-type walk reaches every TSIR position (T-P0-33)" (l. 29) and "module effect summary reaches every TSIR position (T-P0-38)" (l. 96) exercise **front analyses**;
  - "one-level child API and field-role tables (T-P0-38)" (l. 60) exercises **only the walker**.
- `packages/front/test/tsir-walk-guard.test.ts` (`RULES`, `violationsIn`, `withoutComments`, and the test at l. 104 that pins `from "…/tsir-walk.ts"` imports).
- `packages/front/test/support/tsir-positions.ts` (167 lines): `exprCases`, `moreExprPositions`, `blockHosts`, `stmtPositions`, `stmtKindCovered`, `exprPositions`, `syntheticProgram`.
- `packages/tsir/package.json` (`exports: { ".": "./src/index.ts" }`), `packages/tsir/src/index.ts`, `packages/tsconfig.json` (includes `*/test/**/*.ts`), `vitest.config.ts` (includes `packages/*/test/**/*.test.ts`).
- The importers:

  | File | Imports |
  |---|---|
  | `front/src/effects.ts:4` | `exprParts`, `walkStmts` |
  | `front/src/tsir-scope.ts:2` | `exprParts`, `placeExprs` |
  | `front/src/throws.ts:4` | `walkStmts` |
  | `front/src/lower/receiver-mutation.ts:4` | `walkExpr`, `walkStmts` |
  | `front/src/lower/gen.ts:6` | `walkStmts` |
  | `front/src/lower/module.ts:71` | `walkStmts` |
  | `front/src/ownership/{exact,integrate,local,params}.ts` | various |
  | `translate/test/widening-flows.test.ts:4` | position tables |
  | front tests | `receiver-mutation`, `effects-trust`, `ownership-local`, `ownership-params`, `ownership-exact` |

## Deliverables
- `packages/tsir/src/walk.ts`: the content of `front/src/tsir-walk.ts`, byte-for-byte except for imports (`./schema.ts`) and the header comment's paths.
- `packages/tsir/src/index.ts`: one appended line `export * from "./walk.ts"`.
- `packages/front/src/tsir-walk.ts`: **deleted**. There is no re-export shim; every importer switches to `@ts-lean/tsir`.
- `packages/tsir/test/support/positions.ts`: the content of `front/test/support/tsir-positions.ts`, imports switched to `../../src/index.ts` types.
- `packages/front/test/support/tsir-positions.ts`: **deleted**.
- `packages/tsir/test/walk.test.ts`: the walker-only describe block ("one-level child API and field-role tables") moved from `front/test/tsir-walk.test.ts`, importing from `../src/walk.ts` and `./support/positions.ts`.
- `packages/front/test/tsir-walk.test.ts`: keeps the two front-analysis describes (thrown types, effect summary). It imports the walker from `@ts-lean/tsir` and positions from `../../tsir/test/support/positions.ts`.
- `packages/tsir/test/walk-guard.test.ts`: the guard moved from `front/test/tsir-walk-guard.test.ts`.
  - It still scans every `packages/*/src` tree (`repoRoot` resolved from `../../..`).
  - Its "scans the source trees" test now looks for `packages/tsir/src/walk.ts`.
  - Its "analyses go through the walker" test matches `from "@ts-lean/tsir"` together with a use of `walkStmts`/`walkExpr`/`stmtParts`/`exprParts` in the same six files.
- `packages/front/test/tsir-walk-guard.test.ts`: **deleted**.
- The listed front source and test files: import lines only.

## Interface
```ts
// packages/tsir/src/walk.ts (exported from "@ts-lean/tsir"; unchanged API)
export interface TsirVisitor { readonly stmt?: (statement: TsirStmt) => void; readonly expr?: (expr: TsirExpr) => void }
export type TsirPart = TsirExpr | readonly TsirStmt[]
export const STMT_FIELDS, EXPR_FIELDS, PLACE_FIELDS, SOURCE_FIELDS, ITEM_FIELDS, SWITCH_CASE_FIELDS, EXPR_FIELD_FIELDS  // replaced by FIELD_ROLES in T-FLOW-02
export function placeExprs(target: Place): readonly TsirExpr[]
export function stmtParts(s: TsirStmt): readonly TsirPart[]
export function exprParts(e: TsirExpr): readonly TsirPart[]
export function walkStmts(statements: readonly TsirStmt[], visitor: TsirVisitor): void
export function walkExpr(root: TsirExpr, visitor: TsirVisitor): void
```
Invariants are unchanged:
- every `switch` ends in `assertNever`;
- the field tables are mapped types (a new field fails to compile);
- a node reachable twice is visited once per walk.

## Instructions
1. **Start clean.** Check that T-BUG-05, T-BUG-06 and T-P2-56 are `done` (`node .tasks/tracker.mjs` lists this task under "Eligible now"). Create the worktree per PROTOCOL §6.
2. **Check for collisions.** Confirm `@ts-lean/tsir` exports no name that collides with the walker's (`TsirVisitor`, `TsirPart`, `STMT_FIELDS`, …):
   ```sh
   rg -n "export (const|function|type|interface) (TsirVisitor|TsirPart|STMT_FIELDS|EXPR_FIELDS|PLACE_FIELDS|SOURCE_FIELDS|ITEM_FIELDS|SWITCH_CASE_FIELDS|EXPR_FIELD_FIELDS|placeExprs|stmtParts|exprParts|walkStmts|walkExpr)\b" packages/tsir/src
   ```
   The expected result is no match. If there is one, stop under PROTOCOL §10.
3. **Move the walker.** `git mv packages/front/src/tsir-walk.ts packages/tsir/src/walk.ts`.
   - Change its import to `import type { ArrayItem, ExprField, ObjectSource, Place, SwitchCase, TsirExpr, TsirStmt } from "./schema.ts"`.
   - Update the header comment's two paths (`packages/front/test/tsir-walk-guard.test.ts` → `packages/tsir/test/walk-guard.test.ts`, `tsir-walk.test.ts` → `packages/tsir/test/walk.test.ts`).
   - Append `export * from "./walk.ts"` to `packages/tsir/src/index.ts`.
4. **Switch the front importers** to `import { … } from "@ts-lean/tsir"` (type-only names with `type`). `@ts-lean/front` already depends on `@ts-lean/tsir` (`packages/front/package.json`). Run `pnpm tsc -p packages/tsconfig.json` after each file; it must stay at exit 0.
5. **Move the position tables.** `git mv packages/front/test/support/tsir-positions.ts packages/tsir/test/support/positions.ts`, then fix its type import. Update the imports of the six front test files and of `packages/translate/test/widening-flows.test.ts` (`../../tsir/test/support/positions.ts`).
6. **Split `tsir-walk.test.ts`.**
   - Move the describe "one-level child API and field-role tables (T-P0-38)" into a new `packages/tsir/test/walk.test.ts`, which imports `../src/walk.ts` and `./support/positions.ts`.
   - Leave the two analysis describes in `packages/front/test/tsir-walk.test.ts` with updated imports.
   - Assertions stay unchanged.
7. **Move the guard.** `git mv packages/front/test/tsir-walk-guard.test.ts packages/tsir/test/walk-guard.test.ts`.
   - Fix `repoRoot` if the relative depth changes. It is still `../../..` from `packages/tsir/test`.
   - Update the path the non-vacuity test expects (`packages/tsir/src/walk.ts`).
   - Rewrite the "analyses go through the walker" test to assert, for each of the six files, an import from `"@ts-lean/tsir"` that names at least one of `walkStmts`, `walkExpr`, `stmtParts`, `exprParts`.
8. **Leave no stale spelling.** Run `rg -n "tsir-walk|tsir-positions" packages scripts tests`; the only remaining match may be prose in comments that you updated to the new paths.
9. **Run the full gate:** `pnpm check` in the worktree.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/tsir/test/walk.test.ts`, the walker's own contract (one-level API = walk; `child` fields = what the API exposes). It is moved, not rewritten.
- **Deleted (moved):**
  - `packages/front/test/tsir-walk-guard.test.ts` → `packages/tsir/test/walk-guard.test.ts`;
  - `packages/front/test/support/tsir-positions.ts` → `packages/tsir/test/support/positions.ts`.
- **Kept unchanged (regression guards):**
  - the thrown-type and effect-summary position sweeps in `packages/front/test/tsir-walk.test.ts`;
  - every ownership test;
  - `packages/translate/test/widening-flows.test.ts`, with its import path only changed.

## Acceptance criteria
- [ ] The walker lives in tsir — `test -f packages/tsir/src/walk.ts && test ! -e packages/front/src/tsir-walk.ts` → exit 0
- [ ] No stale import remains — `rg -n 'tsir-walk\.ts|tsir-positions\.ts' packages scripts tests` → no match outside comments that name the new paths
- [ ] Walker tests pass — `pnpm vitest run packages/tsir/test/walk.test.ts packages/tsir/test/walk-guard.test.ts` → all pass, and the guard's "scans the source trees" test counts > 20 files
- [ ] Front sweeps are unchanged — `pnpm vitest run packages/front/test/tsir-walk.test.ts packages/front/test/ownership-exact.test.ts packages/front/test/ownership-local.test.ts packages/front/test/ownership-params.test.ts packages/front/test/receiver-mutation.test.ts packages/front/test/effects-trust.test.ts` → the same test count as on `main` (record both counts), all pass
- [ ] The widening guard still passes — `pnpm vitest run packages/translate/test/widening-flows.test.ts` → all pass
- [ ] Typecheck — `pnpm tsc -p packages/tsconfig.json` → exit 0
- [ ] TSIR goldens are unchanged — `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → "goldens byte-identical"
- [ ] Corpus is unchanged — `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → "corpus files byte-identical"
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- **No shim in `front`.** A `front/src/tsir-walk.ts` that re-exports from tsir would leave two import paths, and the guard test would pass for the wrong reason. Delete the file.
- **Test-only imports across packages** (`front/test` → `tsir/test/support`) are allowed; `translate/test/widening-flows.test.ts` already does this. Source-level imports must follow ADR-EL-002/004: `tsir/src` imports nothing from another package.
- **In-flight claims.** `lower/module.ts` is touched by T-P2-56 (PROTOCOL §3.4). This task depends on it; do not claim until it is `done`.
- **Guard assertions must be re-pointed, not dropped.** The guard's "analyses go through the walker" assertion is what keeps new analyses honest (T-P0-38). If the regex is too loose (for example, any import from `@ts-lean/tsir`), it becomes vacuous. It must require a walker function name in the import.

## Out of scope
- The flow-role table and deriving the walker's children from it: T-FLOW-02.
- Switching the translator's and the SMT encoder's untyped walkers to `walk.ts`: T-REF-01 (reference graph) and T-FLOW-05/T-FLOW-09 (flows).
- Moving TSIR type helpers (`unaliased`, `recordOf`, primitive kinds): T-SRC-01/T-SRC-02.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T05:00Z · claude-impl-flow01 · in-progress → review
- Did: `git mv` front/src/tsir-walk.ts -> tsir/src/walk.ts (import and header-path edits only), one appended `export * from "./walk.ts"` in tsir/src/index.ts; front/test/support/tsir-positions.ts -> tsir/test/support/positions.ts; guard moved to tsir/test/walk-guard.test.ts (scans `packages/*/src`, non-vacuity test looks for tsir/src/walk.ts, "analyses go through the walker" now parses the `@ts-lean/tsir` import list of the six files and requires a walker name: walkStmts/walkExpr/stmtParts/exprParts, optionally aliased); walker-only describe moved to tsir/test/walk.test.ts; all front importers and front/translate tests switched to `@ts-lean/tsir` / the new positions path (no shim, imports merged into the existing `@ts-lean/tsir` import line). Stale comment paths updated.
- Acceptance: `test -f packages/tsir/src/walk.ts && test ! -e packages/front/src/tsir-walk.ts` -> ok; `rg 'tsir-walk\.ts|tsir-positions\.ts' packages scripts tests` -> no match; `pnpm vitest run packages/tsir/test/walk.test.ts packages/tsir/test/walk-guard.test.ts` -> all pass (walk.test 2 tests, guard 4 tests; guard "scans the source trees" > 20 files); six front files: 2801 tests on the pre-split tree (equal to main's count, positions unchanged) -> 2799 front + 2 in tsir/walk.test.ts = 2801, all pass; `pnpm vitest run packages/translate/test/widening-flows.test.ts` -> pass; `pnpm tsc -p packages/tsconfig.json` -> exit 0; `gen-tsir-goldens.mjs --check` -> 48 goldens byte-identical; `gen-corpus-lean.mjs --check` -> 129 corpus files byte-identical; `node .tasks/tracker.mjs` -> only "TRACKER.md is stale" (expected: the status flip is on the branch, TRACKER is regenerated on main at merge); `pnpm check` -> exit 1 solely from the known baseline tests/differential/evaluate-decision.differential.test.ts (3 failed, `fiber.succeedWith is not a function`, sibling ../qadi effect@4.0.0); 181/182 files, 4587 passed. Because the chain aborts at vitest, every scripts/check-steps module with prefix >= 49 was run individually (49-53, 60, 70-79, 80-drt-pr, 80-lake-oracle): all green.
- Evidence: branch tsl/T-FLOW-01-walker-into-tsir; no digest/golden/corpus changes.
- Deviations: none (no spec/ change, so no CCR reserved).
- Open: none.
- Next: T-FLOW-02 builds FIELD_ROLES in packages/tsir/src/walk.ts; reviewer should re-run the regenerators after rebase (nothing expected to change).

### 2026-10-04T06:10Z · claude-reviewer-flow01 · review → done
- Verdict: approved. Pure move confirmed: `git diff -M` shows walk.ts differs from the old tsir-walk.ts only in the import line and two header-comment paths (97% similarity rename); positions.ts differs in the import line only; no `front/src/tsir-walk.ts`, no shim or re-export; `rg 'tsir-walk\.ts|tsir-positions\.ts' packages scripts tests` -> no match.
- Guards: walk-guard still scans every `packages/*/src` (files > 20, includes tsir/src/walk.ts); the "go through the walker" test parses the `@ts-lean/tsir` import list and requires a walker name (walkStmts/walkExpr/stmtParts/exprParts), so it is not vacuous. Test names: front tsir-walk 6 -> 4, + tsir walk 2 (moved block, assertions identical), guard 4 -> 4; nothing dropped.
- Commands: six front files 2801 tests on main and 2801 on the branch (2799 front + 2 in tsir/walk.test.ts); tsir walk.test + walk-guard 6 pass; widening-flows 16 pass; `pnpm tsc -p packages/tsconfig.json` exit 0; gen-tsir-goldens --check 48 byte-identical; gen-corpus-lean --check 129 byte-identical; check-steps >= 49 run individually (19 modules) all ok, again after the final rebase; `pnpm check` run twice (before and after rebase onto main 74c640d0): sole failure is the baseline tests/differential/evaluate-decision.differential.test.ts (3 tests, fiber.succeedWith), 183/184 files, 4628 passed.
- Open: none. Next: T-FLOW-02.
