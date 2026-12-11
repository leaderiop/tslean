---
id: T-P2-91
title: "Translate Stryker raise, expr.ts slice s09: `typeTestDecision`, `typeofUnionEquality` … before `emitOptionalChainCall` ≥ 80 (strict full-denominator, cold run)"
phase: P2
lane: translate
status: in-progress
owner: wf44-impl-T-P2-91
claimed_at: 2026-12-11T02:56:59Z
size: M
priority: normal
depends_on: [T-P2-72, T-P2-95]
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

This slice of `packages/translate/src/expr.ts` reaches a **strict full-denominator** score ≥ 80 over the slice's mutants, measured by a **cold, non-incremental** narrowed run at the branch's own head (D-15). This is a work unit: its acceptance is progress evidence, not a claim about the file. The file and package claim comes only from T-P2-69's attestation.

Slice s09: from the doc comment of `function typeTestDecision` to the line before the doc comment of `function emitOptionalChainCall`. At main 29a2620c that is lines **1606-1777**, 356 mutants (Stryker's instrumenter count, static ones included). The anchors are the contract: re-derive the line range from them on your rebased tree, and cite it.

## Why

T-P2-72 measured 11.5 to 31 s per mutant at concurrency 4, so the whole of `expr.ts` (about 3,050 mutants) is 9 to 24 h of wall time, which no single session can run, fix and re-run. A slice of 356 mutants is about 68 to 184 min per run. Re-scoped by the owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15 (`.tasks/decisions/D-15-mutation-ledger.md`): slices stay as work units, but their scores do not add up to the file's. Stryker 10.1.1's `locationIncluded` mutates only nodes lying entirely inside a range, so **cut-spanning mutants belong to no slice**: at least the `emitExprInner` body `BlockStatement` (331-949 at 29a2620c), plus every other node crossing a slice boundary (T-P2-94 lists them). They are covered only by the T-P2-69 attestation. Slices are also scored at different commits while `expr.ts` keeps changing.

## Instructions

1. Re-derive the range from the anchors; run `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:<start>-<end> npx stryker run stryker.config.mjs` (never with `TSL_STRYKER_INCREMENTAL=1` for the final run) detached (nohup, exit file, wait with repeated foreground `timeout 540` polls) under the §14 load guard. Copy the JSON report to `.tmp/` in the worktree.
2. Kill survivors and no-coverage mutants in new in-process files `packages/translate/test/mutation-expr-s09*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-expr-s09*/`). Assert behaviour the spec or a model states, not the mutant's text. Do not spawn processes in them. Check each kill by applying the mutant alone and restoring the source (`git diff --quiet packages/translate/src`).
3. Re-run the narrowed slice once at the end, **cold** (no incremental file, `TSL_STRYKER_INCREMENTAL` unset) at the branch's head commit. Compute the strict full-denominator score with T-P2-95's `fullDenominatorScore`: Survived, NoCoverage, Ignored (static, under the iterate profile), missing, unregistered-equivalent and unconfirmed time-based Timeout mutants count as undetected. If the slice's only-static share makes 80 unreachable under the iterate profile, stop and report (§10): the audit profile (T-P2-100) measures those mutants, and the threshold is never lowered.
4. Timeouts: "Hit limit reached" counts as detected; a time-based Timeout counts as detected only if it times out again when re-run at 1-minute load ≤ 24 with `timeoutFactor` ×2 (record the re-run); otherwise it is undetected. Equivalent mutants count as undetected unless they are entries of the committed register `.plan/mutation-equivalents.json` (T-P2-109) that passed §9 review; a handoff-only equivalent never adjusts the score (above 2 % registered equivalents: stop and report, §10).

## Acceptance criteria

- [ ] the final **cold, non-incremental** narrowed run of the slice at the branch's head reaches a strict full-denominator score ≥ 80 over the slice's mutants; cite the head commit, the range, the standard and the strict score, the Killed/Survived/NoCoverage/Ignored/Timeout (Hit-limit vs time-based) counts and the report path
- [ ] the reviewer cites the cold run's commit and both scores (re-running it, or confirming its sources equal the head's)
- [ ] `npx vitest run packages/translate` green
- [ ] `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- The reviewer samples mutants of the slice, not of the whole file.
- Cut-spanning mutants (at least the `emitExprInner` body `BlockStatement`, 331-949) are in no slice; do not claim the file's score from the slices. They are covered only by the T-P2-69 attestation.
- An incremental run, or a run at another commit, is not acceptance evidence (D-15).
- Other tasks edit `expr.ts` (T-P0-36, T-FLOW-32, T-P2-80): if a rebase moves the anchors, re-derive the range and re-run once.

## Out of scope

- Other slices; the config (T-P2-70); the file and package claim (T-P2-69's attestation, D-15).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from T-P2-72's blocker (whole-file run 9 to 24 h). Decision (orchestrator recommendation, owner standing instruction "cleanest solution"): split by mutant-balanced slices with exact narrowed runs; no sampling, no smaller test set, no config change.

### 2026-12-02 · orchestrator · re-scoped (agent panel)
- Decision: owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15. Accepted on a COLD non-incremental narrowed run at its own head, strict full-denominator ≥ 80 over the slice's enumerated mutants; the reviewer cites the cold run's commit and both scores.
- Deleted the claim that ten slices at ≥ 80 give the file ≥ 80 exactly: cut-spanning mutants (at least the `emitExprInner` body `BlockStatement`, 331-949) belong to no slice and are covered only by the T-P2-69 attestation.
- depends_on += T-P2-95 (the strict scoring function). Title, Goal, Why, Instructions 1, 3, 4, Acceptance, Pitfalls and Out of scope edited.
