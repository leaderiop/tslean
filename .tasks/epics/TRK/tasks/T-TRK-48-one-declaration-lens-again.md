---
id: T-TRK-48
title: "The record and alias lookups that grew back outside `decls.ts` read the declaration lens, and a guard test keeps it so"
phase: TRK
lane: front
status: done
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
- [x] `rg -n '^(export )?(function|const) (unaliased|recordOf|recordsOf|resolveDecl|resolveAlias|resolveType|fieldValueType)\b' packages/*/src` → only `packages/tsir/src/decls.ts`
- [x] `rg -n '"resolve" in' packages/*/src` → only `packages/tsir/src/decls.ts`
- [x] `npx vitest run tests/declaration-lens-guard.test.ts packages/tsir/test/decls.test.ts packages/front packages/translate` → exit 0
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (byte-identical)
- [x] `pnpm typecheck:packages` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- A cyclic alias is `unresolved` in the lens, and `unaliased` returns the ref unchanged: `holdsRecord` must then answer `true`.

## Out of scope
- The other depth bounds of `packages/*/src` (FINAL.md §6(b)).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T15:44Z · wf134-impl-T-TRK-48 · in-progress → review
- Did: `effect.ts` calls the lens's `recordOf`; `unknown-holders.ts`, `lower/unknown-uses.ts` and `declResolver` (`builtins/forms.ts`) read `typeTable(decls).decl(id)`; `typeResolverOf` (`lower/expr.ts`) returns `declResolver(declarations(ctx.types))`; `holdsRecord` (`ownership/exact.ts`) resolves through `unaliased` before its `switch`. `decls.ts`: the raw `lookup` treats a table as a resolver only when its `resolve` is a function, the guard two of the removed copies had. New tests: `tests/declaration-lens-guard.test.ts` (13), `packages/front/test/ownership-exact-alias-chain.test.ts` (4), `packages/translate/test/effect-requirement-projection.test.ts` (4).
- Acceptance:
  - `rg -n '^(export )?(function|const) (unaliased|…|fieldValueType)\b' packages/*/src` → exit 0, only `packages/tsir/src/decls.ts` (5 lines)
  - `rg -n '"resolve" in' packages/*/src` → exit 0, only `packages/tsir/src/decls.ts:27`
  - `npx vitest run tests/declaration-lens-guard.test.ts packages/tsir/test/decls.test.ts packages/front packages/translate` → exit 0, 431 files, 13088 tests
  - `gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 158 byte-identical; `gen-loop-examples.mjs --check` → exit 0
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0
  - `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-TRK-48` → exit 0, 11 paths, all inside
  - "`pnpm check` exits 0": left unticked, deferred to §9 step 5. Because call sites moved to a new owner (§7 exception (c)) the implementer ran `TSL_CHECK_PROFILE=ci pnpm check` once on the final code → exit 0, "all steps passed", 656 of 657 test files, 18206 passed, 3 failed (the known `evaluate-decision.differential` tests). It covers the whole suites of tsir, front and translate and every check-step but 68.
- Tree: code commit 4ade9c56e, tree ad081b3ee; base 5f05d14e9. Only this task file changed after the full check.
- Baseline-only: yes.
- Red first: with main's sources, the guard test fails on 5 lines in 4 files and 2 of the 4 alias-chain tests fail (40 links to an enum, 40 to a number array); the alias-cycle and record cases pass on both, as does the whole projection test (no behaviour change there).
- Probes: 13 mutations, 13 killed, 0 survivors:
  - `holdsRecord` without `unaliased` → ownership-exact-alias-chain, "longer than 16 links to an enum"
  - alias cycle answers `false` → same file, "an alias cycle is judged to hold a record"
  - depth bound answers `false` → same file, the alias-cycle test (`L = L[]`)
  - enum answers `true` → same file, "longer than 16 links to an enum"
  - `unknown-holders` lookup in an empty table → mutation-project-core-unknown-holders
  - `unknown-uses` lookup in an empty table → unknown-holder-records, unknown-passthrough-params
  - `declResolver` lookup in an empty table → tsir form-migration, mutation-forms
  - `typeResolverOf` over an empty table → unary-plus (seen only in the whole front suite)
  - `projectionOf` inner / outer record not found (2) → effect-requirement-projection. Both survived the existing Effect emission and oracle tests, hence the new file
  - `yield*` port record not found; port read record not found (2) → effect-gen-emission, effect-oracle
  - lens lookup without the function guard → mutation-project-core-unknown-holders
- Hubs: `hub packages/front/src/lower/expr.ts`: clean (`git merge-tree --write-tree --name-only` with T-P6-100's branch at 386e5a1f0 → exit 0; the reviewer of whichever lands second re-checks). `packages/tsir/src/builtins/forms.ts`: no co-holder.
- Regenerated artifacts: unchanged.
- Flakes: no load flake. One environment fault: the copied `.lake` was cold, two parallel test files built it at once and left an empty `Map.c.o.export`, so `effect-oracle` and `effect-data-channel` failed to link (undefined symbols). Deleting that object in this worktree fixed it; both pass alone and in the full check.
- Deviations: (1) three touches amendments on `main`, each before the edit: 5a2c8ebc1 (front test), c8186f7bf (`decls.ts`; without the guard the existing test "a table is a resolver only when its `resolve` is a function" fails, and the task says the behaviour does not change), 5f05d14e9 (translate test). (2) The assignment names only §7 exceptions (a)/(b) for an implementer full check; the protocol's (c) applies here and was followed.
- Open: `programTypeResolver` (`packages/front/src/throws.ts:70`) is another hand-written `TypeResolver`, with `resolve` and `declares` only. It reads the lens (`unaliased`, `TypeTable.decl`), so it is no copy under D-09 and is not in this task's table; replacing it by `declResolver` would add `enumerates` and `fields`, which may change form derivation. Left alone, not filed.
- Next: reviewer. T-TRK-EXIT waits on this task.

### 2026-12-23T16:40Z · wf134-rev-T-TRK-48 · review → review (approved (train))
- Did: reviewed the diff against Deliverables, Pitfalls, Out of scope and D-09/D-10; rebased onto `main` twice (T-P6-96 and T-P6-100 landed during the review, then two plan-only commits); no conflict, `git range-diff` shows the five commits unchanged. Verdict: **approved (train)**.
- Acceptance (reviewer's own runs, on the tree rebased onto d967f4b7a, 2220ceaa3; the commits of `main` after it change only plan files):
  - the `function|const` grep → only `packages/tsir/src/decls.ts` (5 lines); `rg '"resolve" in'` → only `packages/tsir/src/decls.ts` (1 line)
  - `npx vitest run tests/declaration-lens-guard.test.ts packages/tsir packages/front packages/translate tests/vitest-projects.test.ts tests/mutation-scope.test.ts tests/t-p5-08-adapter-boundary.test.ts` → exit 0, 475 files, 15233 tests (a superset of the acceptance command, of the §7 package suites and of the eight train-bounce guards); before the rebase: exit 0, 473 files, 15217 tests
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check` → exit 0, byte-identical (53 goldens, 158 corpus files)
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-TRK-48` (11 paths, all inside) → exit 0
  - check-steps 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 79, 83, 84, 85, 88 → exit 0 each
  - "`pnpm check` exits 0": not run, left unticked for the train (§9.1)
- Tree: 1f4ff07950fad17e34b540368ef170c614ace724 before this entry; base 6deb3f790.
- Baseline-only: yes (no failure at all in the runs above; the 3 known tests are outside them).
- Red first, reproduced: with `main`'s seven sources the guard test and two alias-chain tests fail (3 failed, 18 passed).
- Probes: 22 independent mutations, 20 killed, 2 survivors. Killed: `holdsRecord` (declaration looked up by the alias's id; option, map value, function result, tuple), `declResolver` (enumerates, fields, declares), the lens (function guard inverted; raw `decl` following aliases), `projectionOf` (records swapped; outer not checked), `holdsUnknown` (unknown id), the guard test (a copy planted in front, cli and drt; scan not recursive; `const` dropped; double quote dropped; trailing word boundary dropped).
  - Survivors, both on lines this task did not change, run against targeted files only: `holdsRecord` answers `false` for a direct ref to an undeclared id, and `admittedShape` (`unknown-uses.ts`) answers `true` for one. Not a finding against this task.
- Hubs: `hub packages/front/src/lower/expr.ts: clean` (co-holder T-P6-100 merged first; the rebase had no conflict in it). `packages/tsir/src/builtins/forms.ts`: no co-holder.
- Regenerated artifacts: unchanged (R4: none listed).
- Flakes: none.
- Deviations: (1) the three touches amendments are on `main`, each before its edit: accepted. The `decls.ts` guard keeps the behaviour of two removed copies, and inverting it is killed. (2) The implementer's full check under §7 (c): accepted, the protocol wins over the prompt. (3) The cold `.lake` fault: did not occur in the reviewer's runs. (4) `programTypeResolver` left alone: accepted, it reads the lens and is outside this task's table.
- Open: the alias-chain test's "an id no declaration has" case reaches the id through aliases, so it does not cover a direct ref (first survivor).
- Next: the merge train.

train: ready

### 2026-12-23T17:21Z · wf134-train-3 · review → done (merge train §9.1)
- Did: boarded the branch alone at d3a1841ab, already linear on `main` 6deb3f790 (no rebase, no conflict); `main` did not move during the gate.
- full gate: train wf134-train-3, `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "all steps passed", 658 of 659 test files, 18222 passed, 3 failed (the known `evaluate-decision.differential` tests)
- Tree: the gate ran on d3a1841ab; only this task file changed after it.
- Baseline-only: yes.
- Regenerated artifacts: none listed, R4 not needed.
- Flakes: none.
