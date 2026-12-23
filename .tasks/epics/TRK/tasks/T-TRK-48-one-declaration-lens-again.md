---
id: T-TRK-48
title: "The record and alias lookups that grew back outside `decls.ts` read the declaration lens, and a guard test keeps it so"
phase: TRK
lane: front
status: in-progress
owner: wf134-impl-T-TRK-48
claimed_at: 2026-12-23T14:06Z
size: S
priority: normal
depends_on: [T-P6-60, T-P6-82, T-P6-83, T-P6-95]
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/translate/src/effect.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/unknown-holders.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/ownership/exact.ts"
  - "tests/declaration-lens-guard.test.ts"
  - "packages/translate/test/effect-requirement-projection.test.ts"
  - "packages/tsir/src/decls.ts"
  - "packages/front/test/ownership-exact-alias-chain.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09, D-10]
findings: [C11.3, C11.5]
fulfils: []
relates: [T-TRK-EXIT]
---

# T-TRK-48 — The record and alias lookups that grew back outside `decls.ts` read the declaration lens, and a guard test keeps it so

> **Filed 2026-12-22 under PROTOCOL §6 step 5** by `wf130-impl-T-TRK-EXIT` on `main`, from T-TRK-EXIT's re-check of every finding on `main` `d0e3fd07f` (D-01 §6, FINAL.md §6(a)). It is filed in TRK because the finding's own epic exit is `done` and a `done` task cannot depend on an open one (V3); T-TRK-EXIT depends on it.

## Goal
D-09's duplication check holds again: `recordOf`, `resolveDecl` and their siblings are defined only in `packages/tsir/src/decls.ts`, and no alias is followed under a depth cut-off. A guard test keeps it so.

## Why
D-09 Verification: `grep -rnE 'function (unaliased|recordOf|recordsOf|resolveDecl|resolveAlias|resolveType)\b' packages/*/src` → only `tsir/src/decls.ts`. On `main` `d0e3fd07f` it also prints `packages/translate/src/effect.ts:94`. The tasks that closed C11.3 and C11.5 (T-SRC-01, T-SRC-02, T-SRC-05) had removed every copy; these are there now (T-P6-60, which this task waits for, edits `forms.ts`):

| Site | Copy | Added by |
|---|---|---|
| `packages/translate/src/effect.ts:94` | `recordOf`: the lens's `recordOf` again, over `ctx.program.facts.types` | T-P5-03b |
| `packages/front/src/unknown-holders.ts:4` | `const resolveDecl`: the lens's private `lookup` under the name of another lens function | T-P0-79 |
| `packages/front/src/lower/unknown-uses.ts:122` | the same `"resolve" in decls` lookup, inline | T-P0-46 |
| `packages/front/src/ownership/exact.ts:1248` | `holdsRecord` follows an alias with `depth + 1` and stops at `depth > 16`: an alias walk with a depth cut-off | T-P6-70 |
| `packages/tsir/src/builtins/forms.ts:1488` | `declOf`, the same `"resolve" in decls` lookup inside `declResolver` | T-BLT-06 |
| `packages/front/src/lower/expr.ts:1388` | `typeResolverOf`: the four members of `declResolver` (`builtins/forms.ts`) written a second time | T-BLT-03, T-BLT-36 |

No wrong output is known: `holdsRecord` answers `true` past the bound (it refuses), and the front produces no TSIR alias today (SRC-exit R1).

## Findings addressed
- C11.3 (duplicated record and declaration lookups) and C11.5 (a hand-written alias walk in the front): closed again, in full.

## Decision
- D-09 and D-10 ("one alias resolver, `decls.ts`"). Type folds that treat `alias` as one case with a visited set are not resolvers (SRC-exit R3): keep them.

## Read first
- `packages/tsir/src/decls.ts` (`typeTable(decls).decl(id)` is the raw lookup the copies need; `recordOf`; `unaliased`); `.tasks/reports/SRC-exit.md` §1.2 and §6 R1 to R3.

## Deliverables
- `effect.ts` calls the lens's `recordOf`. `unknown-holders.ts`, `unknown-uses.ts` and `declResolver` read `typeTable(decls).decl(id)`. `typeResolverOf` returns `declResolver(declarations(ctx.types))`. `holdsRecord` resolves aliases through `unaliased` before its `switch`, so an alias costs no depth and an alias cycle still answers `true`.
- `tests/declaration-lens-guard.test.ts`: the definitions `(function|const) (unaliased|recordOf|recordsOf|resolveDecl|resolveAlias|resolveType|fieldValueType)` exist only in `decls.ts`, and `"resolve" in` appears only there; each pattern is shown red on a planted line.

## Instructions
1. One site at a time; the behaviour does not change.
2. For `holdsRecord`, add a case with an alias chain longer than 16 links to an enum (today `true`, then `false`) and one with an alias cycle (`true`).

## Tests replaced (deleted / moved)
- **New at the interface:** `tests/declaration-lens-guard.test.ts` and the two `holdsRecord` cases.
- **Deleted:** none.
- **Kept unchanged (regression guards):** `packages/tsir/test/decls.test.ts`, `packages/front/test/ownership-exact.test.ts`, the unknown-value and Effect suites.

## Acceptance criteria
- [ ] `rg -n '^(export )?(function|const) (unaliased|recordOf|recordsOf|resolveDecl|resolveAlias|resolveType|fieldValueType)\b' packages/*/src` → only `packages/tsir/src/decls.ts`
- [ ] `rg -n '"resolve" in' packages/*/src` → only `packages/tsir/src/decls.ts`
- [ ] `npx vitest run tests/declaration-lens-guard.test.ts packages/tsir/test/decls.test.ts packages/front packages/translate` → exit 0
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (byte-identical)
- [ ] `pnpm typecheck:packages` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- A cyclic alias is `unresolved` in the lens, and `unaliased` returns the ref unchanged: `holdsRecord` must then answer `true`.

## Out of scope
- The other depth bounds of `packages/*/src` (FINAL.md §6(b)).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
