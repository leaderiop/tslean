---
id: T-P2-76
title: "Translate Stryker raise, area emit: print.ts, program.ts, facade.ts, translation.ts, types.ts, oracle.ts, externals.ts, shapes.ts, unions.ts, refusal.ts, library-args.ts ≥ 80 (ignoreStatic)"
phase: P2
lane: translate
status: review
owner: wf35-impl-T-P2-76
claimed_at: 2026-12-02T12:48:53Z
size: M
priority: normal
depends_on: [T-P2-70]
human_gate: null
touches:
  - "packages/translate/test/mutation-emit*.test.ts"
  - "packages/translate/test/fixtures/mutation-emit*/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-76 — translate area `emit` reaches a mutation score ≥ 80

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> Part of the split of T-P2-65's package goal; T-P2-69 closes the package. Read T-P2-68's handoff (the per-file table, the probe switch) and T-P2-65's (`mutation-type-decls.test.ts`, the model for these tests).

## Goal

`TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/print.ts,packages/translate/src/program.ts,packages/translate/src/facade.ts,packages/translate/src/translation.ts,packages/translate/src/types.ts,packages/translate/src/oracle.ts,packages/translate/src/externals.ts,packages/translate/src/shapes.ts,packages/translate/src/unions.ts,packages/translate/src/refusal.ts,packages/translate/src/library-args.ts npx stryker run stryker.config.mjs` exits 0 (score ≥ 80, static mutants ignored per T-P2-70).

## Instructions

1. Measure the area with the narrowed run above (`TSL_STRYKER_INCREMENTAL=1`, under the §14 load guard). List survivors and no-coverage per file.
2. Kill them in new in-process files `packages/translate/test/mutation-emit*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-emit*/`). Assert behaviour the spec or a model states, not the mutant's text. Do not spawn processes in them.
3. Timeouts count as detected: check each Timeout is a real non-termination (`Hit limit reached`), not a slow test; list the rest as survivors.
4. Equivalent mutants: record each with the reason; above 2 % of the area, stop and report (§10).

## Acceptance criteria

- [x] the narrowed run exits 0; cite score, Ignored count, and the report path
- [x] `npx vitest run packages/translate` green
- [x] `git diff main...HEAD -- 'stryker.config.*'` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Other areas; the config (T-P2-70); the package close (T-P2-69).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed from T-P2-68's re-measure and the owner's standing instruction to take the orchestrator's recommendation (2026-12-01): translate's score is measured with Stryker's `ignoreStatic` (T-P2-70), and the raise is split per area.

### 2026-12-02T19:52Z · wf35-impl-T-P2-76 · in-progress → review
- Did: seven new in-process test files, `packages/translate/test/mutation-emit-{print,types,shapes,facade,program,oracle,translation}.test.ts` (332 tests, no process spawned, no fixtures needed). They pin the spec behaviour of the printer (surrogates, raw delimiters, comments), the type mapper, unions, refusals, library argument types, shapes, externals, facade rows, the program graph (references, emitOrder, the throws/fixedError/meetsFunctionField/reachesExternal closures, link, import and type-only cycles), the DRT oracle files and translate()'s file assembly, outcome lines and project refusals. Every translation is built inside its `it`, because a mutant is active per test and code run at collection time escapes it.
- Acceptance:
  - `TSL_STRYKER_INCREMENTAL=1 TSL_STRYKER_CONCURRENCY=6 TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=<the 11 files as packages/translate/src/... paths> npx stryker run stryker.config.mjs`: exit 0. Score 95.05 (covered 95.13). Killed 2275, Timeout 31, Survived 118, NoCoverage 2, Ignored 175. Report: `.reports/tmp/stryker/translate/mutation.json`, 309 min. Per file: externals 93.33, facade 94.20, library-args 95.24, oracle 94.79, print 95.77, program 93.47, refusal 100, shapes 96.57, translation 97.96, types 95.68, unions 96.83.
  - Timeouts: 28 of 31 have statusReason `Hit limit reached`, so they are real. Three have no reason: program.ts:385, oracle.ts:197 and print.ts:72. Counted as survivors, the score is 94.93.
  - `npx vitest run packages/translate`: exit 0, 121 files, 2381 tests passed.
  - `git diff main...HEAD -- 'stryker.config.*'`: empty.
  - `pnpm check` exits 0: deferred to §9 step 5.
  - `pnpm typecheck:packages`: exit 0, 0 errors.
  - `node scripts/check-front-hygiene.mjs`: exit 0.
  - `node scripts/check-plan.mjs`: exit 0.
  - `npx vitest run tests/vitest-projects.test.ts tests/test-tree-purity.test.ts`: exit 0, 39 passed.
  - `npx vitest run packages/translate/test/mutation-emit`: exit 0, 332 passed.
- Tree: tests at c4694505, tree 7b0898f61a4a10d1cd37ff990d617019978bb5d9. Base c5104ea2.
- Baseline-only: no.
- Probes: the Stryker run above is the mutation evidence. The diff adds tests only and no guard.
- Equivalents: 27 of 2426, 1.11 %, under the 2 % limit.
  - 25 are sort comparators `a < b ? -1 : a > b ? 1 : 0` at program.ts:215, oracle.ts:131, externals.ts:114, shapes.ts:119 and translation.ts:221. Each was mutated to `<=`, `>`→true/false, `>=` and `<=`. The keys are distinct by construction (ids, Lean names, module paths), and Array.prototype.sort only reads whether the result is negative, so the order never changes. This was checked by experiment on random distinct keys.
  - 2 are switch arms emptied into the arm that follows them, which returns the same value: print.ts:63 `default:` and print.ts:96 `case "match":`.
  - The other survivors are not claimed as equivalent. They are mostly defensive walk checks in program.ts (`typeof v === "object"`, `node.type !== undefined`, memo caches). They still count against the score.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: `.reports/tmp/stryker/translate/mutation.json` (worktree); commits 02c65fe5..c4694505.
- Deviations:
  1. The goal command in this file's Goal spells all 11 paths, and I ran that. The orchestrator's prompt shortened it to `packages/translate/src/print.ts,program.ts,...`. That form mutates only print.ts ("Found 1 of 3448 file(s)"), so I ran with full paths.
  2. I did not measure first with the full config (step 1). That run projected about 14 h while the area was unkilled. I measured with a scratch dev-loop config that ran only the new files. It was untracked and deleted, and never committed. The final measurement is the authoritative one.
- Open: none.
- Next: the reviewer can sample the survivors with the report. 118 survivors remain, 42 of them in program.ts.

