---
id: T-P2-91
title: "Translate Stryker raise, expr.ts slice s09: `typeTestDecision`, `typeofUnionEquality` … before `emitOptionalChainCall` ≥ 80 (ignoreStatic)"
phase: P2
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P2-72]
human_gate: null
touches:
  - "packages/translate/test/mutation-expr-s09*.test.ts"
  - "packages/translate/test/fixtures/mutation-expr-s09*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-91 — expr.ts slice s09 reaches a mutation score ≥ 80

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> One of ten slices that replace T-P2-72's whole-file goal (re-plan 2026-12-02, orchestrator, owner standing instruction). Read T-P2-72's handoff (measured cost, the model test file `mutation-expr.test.ts`) and T-P2-65's.

## Goal

The narrowed Stryker run of this slice of `packages/translate/src/expr.ts` exits 0 (score ≥ 80, static mutants ignored per T-P2-70).

Slice s09: from the doc comment of `function typeTestDecision` to the line before the doc comment of `function emitOptionalChainCall`. At main 29a2620c that is lines **1606-1777**, 356 mutants (Stryker's instrumenter count, static ones included). The anchors are the contract: re-derive the line range from them on your rebased tree, and cite it.

## Why

T-P2-72 measured 11.5 to 31 s per mutant at concurrency 4, so the whole of `expr.ts` (about 3,050 mutants) is 9 to 24 h of wall time, which no single session can run, fix and re-run. A slice of 356 mutants is about 68 to 184 min per run. The file's score is the mutant-weighted mean of its slices, so ten slices at ≥ 80 each give the file ≥ 80 exactly, with no sampling; T-P2-69's package run confirms it.

## Instructions

1. Re-derive the range from the anchors; run `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:<start>-<end> npx stryker run stryker.config.mjs` detached (nohup, exit file, wait with repeated foreground `timeout 540` polls) under the §14 load guard. Copy the JSON report to `.tmp/` in the worktree.
2. Kill survivors and no-coverage mutants in new in-process files `packages/translate/test/mutation-expr-s09*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-expr-s09*/`). Assert behaviour the spec or a model states, not the mutant's text. Do not spawn processes in them. Check each kill by applying the mutant alone and restoring the source (`git diff --quiet packages/translate/src`).
3. Re-run the narrowed slice once at the end; it must exit 0.
4. Timeouts count as detected only when they are a real non-termination; equivalent mutants are recorded with the reason (above 2 % of the slice: stop and report, §10).

## Acceptance criteria

- [ ] the final narrowed run of the slice exits 0; cite the range, score, Killed/Survived/NoCoverage/Ignored counts and the report path
- [ ] `npx vitest run packages/translate` green
- [ ] `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- The reviewer samples mutants of the slice, not of the whole file.
- Other tasks edit `expr.ts` (T-P0-36, T-FLOW-32, T-P2-80): if a rebase moves the anchors, re-derive the range and re-run once.

## Out of scope

- Other slices; the config (T-P2-70); the package run (T-P2-69).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from T-P2-72's blocker (whole-file run 9 to 24 h). Decision (orchestrator recommendation, owner standing instruction "cleanest solution"): split by mutant-balanced slices with exact narrowed runs; no sampling, no smaller test set, no config change.
