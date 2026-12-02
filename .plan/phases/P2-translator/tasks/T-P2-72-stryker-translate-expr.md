---
id: T-P2-72
title: "Translate Stryker, area expr: land the first in-process test file and the slice plan (re-scoped)"
phase: P2
lane: translate
status: review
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

- [x] both narrowed runs exit 0; cite each range, score, counts and report path. Expected: no survivor of the 7 hand-checked mutants remains.
- [x] `npx vitest run packages/translate` green
- [x] `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- The rest of `expr.ts`: T-P2-83..T-P2-92, one slice each. Other areas; the config (T-P2-70); the package close (T-P2-69).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed from T-P2-68's re-measure and the owner's standing instruction to take the orchestrator's recommendation (2026-12-01): translate's score is measured with Stryker's `ignoreStatic` (T-P2-70), and the raise is split per area.

### 2026-12-02T07:40Z · wf35-impl-T-P2-72 · in-progress → blocked
- **Blocked (§10, the plan is wrong for one session): the Goal's narrowed run of `expr.ts` takes about 9 to 24 hours of wall time at the config's concurrency 4.** It cannot be run, re-run after the kills, and waited on inside one implementer session, and it holds the §14 load for that long. T-P2-70's handoff said the same before this task started ("a narrowed run of one large area is still tens of hours. Worth a decision before they start"). No decision has been recorded.
- Evidence (two narrowed runs measured in this worktree, `incremental` off, concurrency 4, committed config, reports copied to the worktree's `.tmp/slice1.json` and `.tmp/slice2.json`):
  - `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:1207-1230 npx stryker run stryker.config.mjs` → exit 0. 25 mutants, 24 Killed, 1 Survived, 0 Ignored, 96.00 %. Dry run: 1222 tests in 5 min 35 s. Total 10 min 25 s, so about 11.5 s per mutant. 18 to 25 covering tests per mutant. Load 1-min 20 to 35.
  - `… TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:331-345 …` → exit 0. 36 mutants, 30 Killed, 5 Survived, 1 NoCoverage, 0 Ignored, 83.33 %. Dry run: 9 min 29 s. Total 28 min 19 s, so about 31 s per mutant. 0 to 513 covering tests per mutant, most 137 to 411. Load 29 to 82.
  - Projection: `expr.ts` has 2,767 mutants (T-P2-68's plan). At 11.5 to 31 s each that is about 8.8 to 23.8 h of wall time, plus a dry run of 5 to 10 min, and the run has to be repeated after the kills. T-P2-70's plan sums the net covering-test time for `expr.ts` at 11,753 machine-minutes. If every mutant ran all of its covering tests (a survivor does), that is about 49 h at concurrency 4. Survivors in the `emitExprInner` slice were 6 of 36, so the area is probably below 80 % today. That is not measured.
- Did, as partial progress inside `touches`: `packages/translate/test/mutation-expr.test.ts` (in-process, spawns nothing). It covers two rules: a `null` literal is `TsLean.JsNum.nan` at `number` and `()` at `null`, `undefined` and `void`; `writesLocal` finds `<name> := …` for a name of any length and does not match a `let`, a pattern `|` or a parenthesised head. That kills all 7 non-Killed mutants of the two slices. I checked each one by hand (applied alone to `src/expr.ts`, then restored; `git diff` of `src/` is empty):
  - 334:44 `true` → "is the unit value at %s" (3 fail)
  - 334:44 `false` → "is NaN at number"
  - 334:44 `!==` → both describes (4 fail)
  - 334:60 `"num"`→`""` → "is NaN at number"
  - 334:74 `"TsLean.JsNum.nan"`→`""` (was NoCoverage) → "is NaN at number"
  - 334:100 `"()"`→`""` → "is the unit value at %s" (3 fail)
  - 1208:60 regex `+` removed → "finds an assignment to a local of any name length"
  - I did not re-run Stryker on the two slices with the new file (load above 24).
- Gates run:
  - `npx vitest run packages/translate/test/mutation-expr.test.ts` → 6 passed.
  - `npx vitest run packages/translate` → exit 0: 108 files, 1435 tests passed.
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-front-hygiene.mjs` → exit 0.
  - `node scripts/check-plan.mjs` → valid. The only warnings are the stale tracker on the branch (by design) and an overlap between T-P3-10 and T-P6-14 that is not ours.
  - `git diff main...HEAD -- 'stryker.config.*'` → empty.
  - Acceptance boxes are not ticked: the narrowed run of the whole area has not been run.
- Unblocking condition (proposal for the orchestrator or owner; the choice changes how the P2 mutation goal is measured, so it is theirs): pick one.
  - (a) Split T-P2-72 into line-range tasks over `expr.ts`, each accepted on its own narrowed run, for example `1-330`, `331-970` (`emitExprInner`, probably split further), `971-1919`. Then add one long detached confirmation run, owned by a run that does not wait in an agent's context. It could reuse an `incremental.json` seeded by the slices. Whether a narrowed incremental run keeps other files' results is unverified.
  - (b) A faster per-mutant path: fewer covering tests per mutant, for example a smaller `mutate`-matched test set for the area.
  - (c) A sampled score with a stated confidence.
  - T-P2-71 and T-P2-73..76 hit the same cost.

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

### 2026-12-02T21:20Z · wf35-impl-T-P2-72 (session wf37-impl-T-P2-72) · blocked → in-progress → review
- Resumed after the orchestrator's re-scope (11ce1789). Same owner and `claimed_at`, no re-claim. Rebased onto `main` 7c8199f0; the task-file conflict kept both handoff entries (blocked entry, then the re-scope entry).
- Ranges re-derived from their anchors on the rebased `src/expr.ts` (each checked byte-identical to the old range with `diff` against the pre-rebase copy):
  - `null` literal arm of `emitExprInner`: still `331-345`.
  - `writesLocal`: was `1207-1230`, now `1214-1237` (+7 from T-P6-14).
- Did: no code change; `packages/translate/test/mutation-expr.test.ts` lands as written. Both narrowed runs re-run detached, one after the other, under the §14 load guard (the script waited at load 36.8 and 28.7 before the second run). Committed config, concurrency 4, `incremental` off. Reports were copied to the worktree's `.tmp/r2a.json` and `.tmp/r2b.json`; Stryker writes to `.reports/tmp/stryker/translate/mutation.json`.
- Acceptance:
  - `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:331-345 npx stryker run stryker.config.mjs` → exit 0. 36 mutants: 36 Killed, 0 Survived, 0 NoCoverage, 0 Timeout, 0 errors. Score 100.00 % (was 83.33 %). 20 min 7 s; load at start `17.84 19.81 22.53`.
  - `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:1214-1237 npx stryker run stryker.config.mjs` → exit 0. 25 mutants: 25 Killed, 0 Survived. Score 100.00 % (was 96.00 %). 9 min 18 s; load at start `21.71 35.76 38.09`.
  - The 7 hand-checked mutants (6 survivors and 1 NoCoverage before) are all killed now.
  - `npx vitest run packages/translate` → exit 0: 120 files, 2071 tests passed (the whole-package pre-review gate).
  - `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → empty (0 bytes).
  - `pnpm check` exits 0 → deferred to §9 step 5 (or the merge train, §9.1).
- Cheap gates:
  - `npx vitest run packages/translate/test/mutation-expr.test.ts` → 6 passed.
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-front-hygiene.mjs` → exit 0.
  - `node scripts/check-plan.mjs` → exit 0: 620 tasks valid, 1 warning (the branch's stale tracker, by design).
  - Check-steps: none apply. The diff adds one in-process test file (it spawns nothing, so no `SPAWNING_TESTS` change) and edits this task file. It changes no refusal code, TSIR, translator output or Lean.
- Implementer mutations: the diff adds no guard, branch, refusal or fallback to the implementation. The mutation evidence for the new tests is the two Stryker runs above: every mutant in both slices is killed. The hand-applied kills are listed in the blocked entry.
- `git diff --name-only main...HEAD` → this task file and `packages/translate/test/mutation-expr.test.ts`, both inside `touches`. No tracker edits.
- Open: none. Next: T-P2-83..T-P2-92 (one slice of `expr.ts` each) can start from this file.
