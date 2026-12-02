---
id: T-P2-72
title: "Translate Stryker, area expr: land the first in-process test file and the slice plan (re-scoped)"
phase: P2
lane: translate
status: in-progress
owner: wf35-impl-T-P2-72
claimed_at: 2026-12-02T05:23:22Z
size: S
priority: normal
depends_on: [T-P2-70]
human_gate: null
touches:
  - "packages/translate/test/mutation-expr*.test.ts"
  - "packages/translate/test/fixtures/mutation-expr*/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-72 — translate area `expr`: first test file and slice plan

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> Part of the split of T-P2-65's package goal; T-P2-69 closes the package. Read T-P2-68's handoff (the per-file table, the probe switch) and T-P2-65's (`mutation-type-decls.test.ts`, the model for these tests).

## Goal

**Re-scoped 2026-12-02** (orchestrator, owner standing instruction "cleanest solution"; see the last handoff entry). Land `packages/translate/test/mutation-expr.test.ts` (already written on the branch) and prove it on the two measured slices. The area's ≥ 80 goal moves to ten mutant-balanced slice tasks, T-P2-83..T-P2-92, which depend on this one.

## Instructions

1. Rebase onto main. `expr.ts` moved (T-P6-14). Re-derive the two slices from their anchors: the `null` literal arm of `emitExprInner` (was 331-345) and `writesLocal` (was 1207-1230).
2. Re-run both narrowed runs with the new file, `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:<start>-<end> npx stryker run stryker.config.mjs`, detached, under the §14 load guard.

## Acceptance criteria

- [ ] both narrowed runs exit 0; cite each range, score, counts and report path. Expected: no survivor of the 7 hand-checked mutants remains.
- [ ] `npx vitest run packages/translate` green
- [ ] `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- The rest of `expr.ts`: T-P2-83..T-P2-92, one slice each. Other areas; the config (T-P2-70); the package close (T-P2-69).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed from T-P2-68's re-measure and the owner's standing instruction to take the orchestrator's recommendation (2026-12-01): translate's score is measured with Stryker's `ignoreStatic` (T-P2-70), and the raise is split per area.

### 2026-12-02 · orchestrator · re-scoped (unblocks the §10 blocker)
- Decision on the implementer's options (orchestrator recommendation, owner standing instruction "cleanest solution", owner request "unblock T-P2-72"):
  - Chose (a), split. Slices are mutant-balanced, each accepted on its own exact narrowed run.
  - Rejected (c), a sampled score: it is not the real score.
  - Rejected (b), a smaller test set: it changes what the score means.
- The file's score is the mutant-weighted mean of its slices. So every slice at ≥ 80 gives the file ≥ 80 exactly. The whole-file and package confirmation stays with T-P2-69.
- Slice boundaries are counted with Stryker's own instrumenter on main 29a2620c. That is 3,054 mutants including static ones, with no tests run. Boundaries follow top-level declarations, and `emitExprInner` is cut at its `case` arms:
  - s01 1-330 (324)
  - s02 331-482 (281)
  - s03 483-638 (284)
  - s04 639-803 (313)
  - s05 804-950 (259)
  - s06 951-1217 (369)
  - s07 1218-1438 (365)
  - s08 1439-1605 (320)
  - s09 1606-1777 (356)
  - s10 1778-1926 (183)
  - Filed as T-P2-83..T-P2-92. Each one is about 1 to 3 h per run.
- This task keeps its owner and branch. It lands the work already done: `mutation-expr.test.ts` and its two slices. On resume the status goes blocked → in-progress → review.
