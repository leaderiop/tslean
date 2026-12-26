---
id: T-P6-367
title: "Move translator tests onto recorded TSIR, batch 4 of 6"
phase: P6
lane: translate
status: done
owner: wf198-impl-T-P6-367
claimed_at: 2026-12-26T21:27Z
size: M
priority: critical-path
depends_on: [T-P6-363]
human_gate: null
touches:
  - "packages/translate/test/nilable-assertions.test.ts"
  - "packages/translate/test/nilable-chain-calls.test.ts"
  - "packages/translate/test/nilable-chain-tag.test.ts"
  - "packages/translate/test/nilable-externals.test.ts"
  - "packages/translate/test/nilable-local-writes.test.ts"
  - "packages/translate/test/nilable-operand-of-or.test.ts"
  - "packages/translate/test/nilable-union-alias.test.ts"
  - "packages/translate/test/nilable-union-conditional.test.ts"
  - "packages/translate/test/null-and-undefined-option.test.ts"
  - "packages/translate/test/null-undef.test.ts"
  - "packages/translate/test/nullish-binder.test.ts"
  - "packages/translate/test/nullish-non-option-left.test.ts"
  - "packages/translate/test/number-literal-unions.test.ts"
  - "packages/translate/test/number-predicates-interpreted.test.ts"
  - "packages/translate/test/object-entries-records.test.ts"
  - "packages/translate/test/omitted-optional-argument.test.ts"
  - "packages/translate/test/omitted-undefined-argument.test.ts"
  - "packages/translate/test/opaque-entries.test.ts"
  - "packages/translate/test/open-function-types.test.ts"
  - "packages/translate/test/option-eq.test.ts"
  - "packages/translate/test/option-truthiness-if.test.ts"
  - "packages/translate/test/optional-chain-in-union-test.test.ts"
  - "packages/translate/test/optional-chain-tag.test.ts"
  - "packages/translate/test/optional-element-both-nils.test.ts"
  - "packages/translate/test/optional-length.test.ts"
  - "packages/translate/test/optional-list-of-unknown.test.ts"
  - "packages/translate/test/oracle-native.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/overload-implementations.test.ts"
  - "packages/translate/test/overloaded-functions.test.ts"
  - "packages/translate/test/port-operation-argument.test.ts"
  - "packages/translate/test/predicate-intersection-narrowing.test.ts"
  - "packages/translate/test/present-by-claimed-intersection.test.ts"
  - "packages/translate/test/present-index-narrowing.test.ts"
  - "packages/translate/test/present-index-optional-binding.test.ts"
  - "packages/translate/test/primitive-or-record-union.test.ts"
  - "packages/translate/test/primitive-unions.test.ts"
  - "packages/translate/test/reads-of-an-absent-tuple.test.ts"
  - "packages/translate/test/record-claimed-as-text.test.ts"
  - "packages/translate/test/opaque-entries-parity-end-to-end.test.ts"
  - "packages/translate/test/support/opaque-entry-rows.ts"
  - "packages/translate/test/oracle-parity-end-to-end.test.ts"
  - "packages/translate/test/convert-parity-end-to-end.test.ts"
  - "packages/translate/test/support/conversion-rows.ts"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-367 — Move translator tests onto recorded TSIR, batch 4 of 6

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
The test files of this batch no longer start the front end.

## Why
Each moved file stops rerunning when only the front end changes.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Move each file with `recorded()`; the assertions do not change.
2. A file held by an active task is left in the list and named in the handoff; do not wait for it.
3. A file whose subject is the front end stays, with its reason, in the end-to-end part of the list.

## Acceptance criteria
- [x] The same number of tests and assertions before and after, per file
- [x] For five files of the batch, a hand-made fault in the translator is caught before and after
- [x] `tests/translate-front-free.json` is shorter by the files moved
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T21:44Z · wf198-impl-T-P6-367 · claimed → in-progress → review
- Note: the assignment said "a reviewer requested changes" and that a worktree existed. Neither did: the task was `todo` with an empty log. It was worked as the new claim its notes also name.
- Did: the 39 files of the claim no longer start the front end.
  - 37 read `recorded(…)`: the import, the call and one line `const recorded = …`; `object-entries-records` writes its own program, so it asks with `{ root: dir }`. Unused `REPO` left three files. 44 recordings and 38 lists are new, all by `node scripts/record-tsir.mjs`, none by hand.
  - Three files compared with a live function of the front end, whose answer no TSIR document holds. That half is now end-to-end, the way T-P6-365 did `convert`:
    - `opaque-entries` (status in the library registry) → `opaque-entries-parity-end-to-end.test.ts`; the table both read is `support/opaque-entry-rows.ts`
    - `oracle` (`holdsUnknown` of each refused entry) → `oracle-parity-end-to-end.test.ts`
    - `primitive-or-record-union` (`missingOnWidening`) → a test more in `convert-parity-end-to-end.test.ts`; the two sources both read are in `support/conversion-rows.ts`
  - `tests/translate-front-free.json`: `toMove` 166 → 127; two entries more in `endToEnd`, with reasons.
- Not moved, held by T-P6-293 (instruction 2), still in `toMove` and added to the touches of T-P6-369: `nonnull-in-chain`, `optional-chain-calls`.
- Acceptance:
  - tests and assertions: a scratch config whose `afterEach` writes `expect.getState().assertionCalls`, on c1223424a and on the branch. The 39 files and `convert-parity-end-to-end`: 236 tests, 2003 assertions before. With the two new files: 246 tests, 2005 assertions after. The lists of (file, test, assertions) are equal except for the three splits: `opaque-entries` 8 rows with one assertion less each and 8 tests in the parity file (its 8 titles lost "the registry entry is opaque"); `oracle` 10 → 9, `primitive-or-record-union` 5 → 3, both found again in the parity files. The 2 more are guards against an empty list there
  - that branch run had a `throw` as first line of `packages/front/src/extract.ts`: 42 files passed, the control `nonnull-in-chain` (not moved) failed with it. Taken out, `git status` clean
  - a fault made by hand, the same files on the base and on the branch, exit 1 each time. The same tests are red with the same first line:

    | Fault in the translator | Files | Red |
    |---|---|---|
    | `Number.isInteger` maps to `isFinite` | `number-predicates-interpreted` | 2 of 4 |
    | `Object.entries` gives the reverse | `object-entries-records` | 2 of 2 |
    | a nil comparison of an option tests `isSome` | `option-eq`, `null-undef`, `null-and-undefined-option`, `optional-element-both-nils` | 7 of 20 |
    | `instanceof Date` is true of the record | `primitive-or-record-union` | 3 of 7 |
    | the payload of a fallible `??` is lost | `nullish-binder`, `nullish-non-option-left` | 4 of 9 |
    | `&&` and `\|\|` of booleans swapped | `record-claimed-as-text` (with `present-index-narrowing`, `nilable-operand-of-or`, green on both) | 1 of 10 |
    | an external is an `axiom` | `opaque-entries` | 9 of 29 |

  - and for the splits, a fault that was red in the old file is red in the parity file:

    | Fault | Before | After |
    |---|---|---|
    | the oracle also refuses a number | `oracle` | `oracle` and `oracle-parity-end-to-end` |
    | `holdsUnknown` stops at a reference | `oracle` | `oracle-parity-end-to-end` |
    | the registry has every built-in as modelled | `opaque-entries`, 5 | `opaque-entries-parity-end-to-end`, 5 |
    | `missingOnWidening` sees nothing | `primitive-or-record-union`, 1 | `convert-parity-end-to-end`, 19, the new test among them |

  - `tests/translate-front-free.json` is shorter by the 39 files: `tests/translate-front-free-guard.test.ts` → passed
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Gates, on the tree rebased onto 0b2d55fd0:
  - `node scripts/record-tsir.mjs --check` → exit 0, 220 recordings, 58.0 s
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-367` → exit 0
  - the 17 static steps of §9.2 rule 3 → exit 3, their pass
  - `npx vitest run --maxWorkers=4` with the 39 files, the three parity files, `convert`, `no-codec-agreement`, `recorded-tsir`, `recorded-tsir-fresh`, `tests/*guard*`, `packages/*/test/*guard*`, `check-extract-callers`, `vitest-projects`, `test-tree-purity`, `longest-first-order`, `suite-record` → **exit 1**: 65 of 66 files, 928 of 929 tests. The red one is not of this task, see *Open*
  - not run: whole package suites (the reviewer's) and the full check (the sentinel's); no generator, no input of one changed
- Implementer mutations: no guard, branch or refusal is added; the faults above are of the code under test
- Baseline-only: not applicable (no full check, §9.2)
- Regenerated artifacts: unchanged; no source of a package is touched. hub: none held.
- Flakes: the first base run had `oracle` and `oracle-native` red, because both built the Lean library at once in a worktree whose `.lake` was older than its sources. After `lake build TsLean tsl-oracle`: 16 of 16. The counts above are of that run.
- Deviations: five paths more than the task names, by a `plan(amend)` on main before the edit (the parity files and their rows).
- Open:
  1. `main` is red without this branch: `tests/test-tree-purity.test.ts` names `packages/front/test/receiver-mutation.test.ts:660, 661, 670`; the same failure in the primary checkout. The sentinel's (§9.2 rule 5).
  2. T-P6-366 changes which files a recording is named by (paths in comments no longer count). If it merges first, run `node scripts/record-tsir.mjs` after the rebase: it makes the missing names and drops the old ones.

### 2026-12-26T22:18Z · wf198-rev-T-P6-367 · review → done (approved, merged under §9.2)
- Diff: test files, recordings, lists and rows only; no source of a package; no tracker on the branch; `node scripts/check-plan.mjs --touches-diff T-P6-367` → exit 0. The two files not moved are held by T-P6-293 (claimed) and are in the touches of T-P6-369 on main. The five added paths are the front end's halves of three files, which no recording can hold: accepted.
- Acceptance, run again by the reviewer with its own scratch config (`expect.getState().assertionCalls` per test), base = 4caaf6fa4:
  - 40 files, 236 tests, 2003 assertions before; 42 files, 246 tests, 2005 after. The rows differ only in the three splits the implementer names. The run after had a `throw` as first line of `packages/front/src/extract.ts`: all 42 green, the control `nonnull-in-chain` red
  - `toMove` is shorter by 39; `tests/translate-front-free-guard.test.ts` green
- Mutations of the reviewer, all 39 files and the parity files on base and branch. Translator, 6 of 7 killed on both, by the same tests: absent options of two kinds equal (1 red), `isNull` / `isUndef` of `Nilable` swapped (14), an omitted optional slot not written (1), an absent `unknown` field reads as null (3), an oracle refusal not recorded (3, and the new parity test), no narrowing of a cast to a union member (1). The 7th (`keptIndexConversion` without its conversion) survives these files on the base as on the branch: no loss of this task
  - front end, 5 of 5 killed on both, on the branch by the parity files: `missingOnWidening` names a wrong path; it finds nothing; `holdsUnknown` skips the fields of a record; it knows no `unknown`; the registry flips two statuses
- Gate: `node scripts/record-tsir.mjs --check` → exit 0, 220 recordings; `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs` → exit 0; the 17 static steps of §9.2 rule 3 → exit 3, their pass
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 340 files, 4733 tests, record c60785d029362372
  - every source guard, the fixed list of the wave, `recorded-tsir-fresh`, `check-extract-callers`, `test-tree-purity`, `longest-first-order` → 653 of 654. Red: `tests/test-tree-purity.test.ts` on `packages/front/test/receiver-mutation.test.ts:660, 661, 670`, red the same way on main alone (4caaf6fa4): the sentinel's (§9.2 rule 5)
  - the runs were on 4caaf6fa4; the commits of main since then change plan and decision documents only
- Flake: `oracle` and `oracle-native` once red in a fresh scratch worktree whose Lean library was not built (two concurrent `lake build`, clang crash); green in the six runs after it
- R4: no regenerated artifact listed or changed. hub: none. baseline-only: not applicable (no full check, §9.2)
