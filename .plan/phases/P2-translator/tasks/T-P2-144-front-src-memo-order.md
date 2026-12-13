---
id: T-P2-144
title: "Front's cross-extraction src memos stop crediting their coverage to the first test in file order (T-P2-121 blocker)"
phase: P2
lane: front
status: in-progress
owner: wf60-impl-T-P2-144
claimed_at: "2026-12-13T04:28:39Z"
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/origin.ts"
  - "packages/front/src/registry/index.ts"
  - "packages/front/test/src-memo-order.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P2-144 — Front's cross-extraction src memos stop crediting their coverage to the first test in file order

> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decision 13 (cost at the root, each change gated on identical mutant statuses at the same commit). Filed by wf59-impl-T-P2-121 (continuing as wf57-impl-T-P2-121, PROTOCOL §6 step 5) from T-P2-121's order check (2026-12-13). T-P2-121 depends on it.

## Goal

On T-P2-121's branch rebased on this task, two whole-package front enumerations whose vitest results caches order the test files differently give the identical plan kind, static flag **and test filter** for every mutant, and no mutant status changes at the same commit.

## Why (measured)

T-P2-121 makes front's mutants non-static (its branch at `ae7fea39`: 30,991 mutants, **574 static** against 25,114 in T-P2-64's census), so most front mutants now run only their covering tests (the test filter). Two enumerations at `ae7fea39` with the scratch detail driver T-P2-141 used (the CLI's output plus each mutant's test filter, hit limit and covering tests), the second with the vitest results cache mirrored so that every one of the 128 cached front files runs in the reverse order (8,128 of 8,128 file pairs inverted): plan kind and static flag identical for all 30,991 mutants; **test filter different for 32**: 31 in `packages/front/src/origin.ts` lines 85 to 111 (`readPackage`) and 1 at `packages/front/src/registry/index.ts:59` (the `catalogueOwners().map(({ owner }) => owner)` callback). Both are module-level memos that outlive an extraction:

- `origin.ts`'s `packageDirectories` (a `Map` keyed by directory): `readPackage` runs once per directory per worker, so only the first test in file order that resolves a library origin under a directory covers it (filter sizes 847 against 875 tests in the two orders);
- `registry/index.ts`'s `cataloguedOwners ??=`: built once per worker, covered by the first test that asks.

Every other module-level cache in `packages/front/src` is a `WeakMap` keyed by a per-extraction object (context, adapter, program, node), so it is rebuilt per extraction and covered by every extracting test. A test filter that depends on file order is a plan that depends on the run, so T-P2-121 is not shipped with it (orchestrator rule, 2026-12-13).

**Status risk to check, same cause (not measured):** front's mutation run has `isolate: false` and runtime mutant activation for non-static mutants. If a worker's `src` modules (and these memos) survive from the dry run and from one mutant run to the next, a mutant inside `readPackage` or inside the `cataloguedOwners` initialiser may never execute in its own run (the memo answers), and survive where it was killed while static.

## Read first

- T-P2-121's handoff (the two enumerations, the comparison, the scratch driver and comparison script it describes).
- `packages/front/src/origin.ts` (`packageDirectories`, `readPackage`, `nearestPackage`), `packages/front/src/registry/index.ts` (`isCataloguedOwner`).
- `packages/front/test/support/extract-cache.ts` (`memoInTests`: what a test-side memo does about the same problem).

## Instructions

1. Make each memo's coverage independent of test order, the smallest change that keeps behaviour: for example scope `packageDirectories` to one extraction (key it by the program, as `programPaths` already is, or pass it through the extraction) so every extraction re-reads its package files; and build the catalogued-owner set eagerly or per extraction. State why the alternative was rejected and the measured cost (an extraction's extra `package.json` reads).
2. Audit `packages/front/src` for any other module-level memo that outlives an extraction (a `Map`, `Set`, `let … ??=` or counter not keyed by a per-extraction object) and treat it the same way or record why it cannot change a plan.
3. Gate: on T-P2-121's branch rebased on this task, two whole-package front enumerations with mirrored vitest results caches give identical plan kind, static flag and test filter for every mutant; and over the changed mutants (an area narrowed to the changed lines of `origin.ts` and `registry/index.ts`), statuses at `main` before and after the change are identical by mutant key (T-P2-103's method).

## Acceptance criteria

- [ ] the two memos (and any other the audit finds) no longer credit coverage by file order; the audit result in the handoff
- [ ] two front enumerations with opposite file orders: identical plan kind, static flag and test filter for every mutant (cite both and the comparison)
- [ ] identical mutant statuses before and after over the changed lines, at one commit (cite both reports and the comparison)
- [ ] `npx vitest run packages/front` green, test count only grown by this task's tests
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A memo moved into a `beforeAll` or computed at module load makes its mutants static (deterministic, but a static mutant runs the whole suite).
- `readPackage` reads the file system: a per-extraction scope must not change which package a file resolves to (`origin.ts`'s `nearestPackage` walk, the `visited` list).

## Out of scope

- T-P2-121's test changes; the score itself (T-P2-64 and its areas); the vitest runner's module reuse between mutant runs (record evidence if found, file it separately).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-13 · wf59-impl-T-P2-121 (as wf57-impl-T-P2-121) · created
- Filed from T-P2-121's order check: 32 of 30,991 front test filters follow vitest's file order through two module-level `src` memos. T-P2-121 is blocked on this task.
