---
id: T-P2-72
title: "Translate Stryker, area expr: land the first in-process test file and the slice plan (re-scoped)"
phase: P2
lane: translate
status: done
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
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): train wf37-train-3, baseline-only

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

### 2026-12-03T00:30Z · wf37-rev-T-P2-72 · review → review (approved (train))
- Verdict: **approved (train)**. Status stays `review`; the merge train (§9.1) runs the full gate and merges.
- §9.1 diff check: `git diff --name-only main...HEAD` lists only this task file and `packages/translate/test/mutation-expr.test.ts`, both inside `touches`. The tracker diff is empty. `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` is 0 bytes. The new file is in-process: `support/translate-one.ts` spawns nothing, so `SPAWNING_TESTS` does not change. No regenerated artifact is listed, so R4 has nothing to regenerate.
- Rebased three times while main moved: onto c50f9f72 (plan only), then 4bf9ce37 (T-FLOW-32, which edits `expr.ts`), then ba953b58 (T-P2-93: `unions.ts`, `codec.ts`) and 3a0d2be0 (plan only). Final branch base: main 3a0d2be0.
- After T-FLOW-32, the ranges were re-derived from their anchors, and each was checked byte-identical with `diff` against the old lines:
  - `null` arm: still `331-345`.
  - `writesLocal`: was `1214-1237`, now `1218-1241`. The +4 lines come from T-FLOW-32's import/hunk at 531.
  - T-P2-93 does not change `expr.ts`. It also leaves every test file that killed a slice mutant unchanged (`git diff --stat 4bf9ce37 ba953b58` over them is empty).
- §9.2 acceptance, re-run by the reviewer. Every Stryker run used the committed config, concurrency 4, `incremental` off (cold) and `ignoreStatic` (translate). Each started under the §14 guard, at 1-min load ≤ 24.
  - On the branch at base c50f9f72:
    - `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:331-345 npx stryker run stryker.config.mjs` → exit 0. 36 of 36 Killed, 100.00 %. 22 min 57 s.
    - The same command with `:1214-1237` → exit 0. 25 of 25 Killed, 100.00 %. 9 min 10 s.
  - At head c8e281b8 (base 4bf9ce37):
    - `:331-345` → exit 0. 36 of 36 Killed, 100.00 %. 12 min 58 s.
    - `:1218-1241` → exit 0. 25 of 25 Killed, 100.00 %. 7 min 36 s.
  - Reports are in the worktree's `.tmp/rev-*.json` and `.tmp/rev3-*.json`. No survivors, no NoCoverage, no timeouts, no Ignored mutants. So the D-15 strict full-denominator score of both slices is also 100 %.
  - The 7 hand-checked mutants are killed: the 6 survivors and the NoCoverage mutant at `334:44/60/74/100` and `1208:60`, now `1219:60`.
  - `npx vitest run packages/translate` → exit 0 on every rebased tree:
    - base c50f9f72: 120 files, 2071 tests.
    - base 4bf9ce37: 120 files, 2072 tests.
    - base ba953b58: 121 files, 2077 tests. Run detached. A first foreground attempt hit my 590 s tool timeout at load ~45 (rc 124, not a test failure).
  - `pnpm check` exits 0: left to the merge train (§9.1).
- §9.3 independent probes (mine). Each was applied alone, the new file was run, then the source was restored. `git diff -- packages/translate` is empty afterwards.
  - Implementation mutants and the test that kills each:
    - regex `[^\s|(]` → `[^\s|]`: killed by "does not take a binding, a pattern or a guard".
    - `^\s*` → `^\s`: killed by "finds an assignment to a local of any name length".
    - `"TsLean.JsNum.nan"` → `"TsLean.JsNum.inf"`: killed by "is NaN at number".
    - `raw("()")` → `raw("none")`: killed by "is the unit value at null/undefined/void" (3 fail).
    - `type.k === "num"` → `=== "str"`: killed by "is NaN at number".
  - Test mutants, each killed (the test goes red):
    - expected `nan` → `inf`.
    - `(x) := 1` expected `true`.
    - `total := 1` expected `false`.
  - Survivors in the new file. Both are outside Stryker's operator set (the slice report has neither mutant) and are recorded as nits, not blockers:
    - (a) Regex `[^\s|(]` → `[^\s(]` (dropping `|`). It is equivalent on the test's `"  | x := 1"`, and on every Lean arm line, which is `| <pat>` with a space. It differs only on `"|x := "`.
    - (b) `line.split("\n").some(l => re.test(l))` → `re.test(line)`. The new file has no binding element with an embedded newline. The slice's own `split` mutants (`every`, `() => undefined`) are killed.
- §9.4 cheap gates on the final rebased tree:
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-front-hygiene.mjs` → exit 0.
  - `node scripts/check-plan.mjs` → exit 0: 636 tasks valid, 1 warning (the branch's stale tracker, by design).
  - `npx vitest run packages/translate/test/mutation-expr.test.ts` → 6 passed.
  - Check-steps: none apply. The diff is test-only, so no refusal code, TSIR, translator output or Lean changes.
- Deviations judged:
  - "No implementer mutations beyond Stryker": accepted. The diff adds no guard or branch. The Stryker slice runs, reproduced above, are the mutation evidence.
  - Untracked `.lake/.lake/`: not committed, left alone.
- **D-15 (c50f9f72), reported conflict.** D-15 reopens the re-scope entry's claim that "every slice at ≥ 80 gives the file ≥ 80 exactly". It also says the amendment for claimed T-P2-72 reaches it through its owner, and that §9 checks it is present.
  - No amendment was delivered: the implementer session ended before c50f9f72, and this review prompt carries none. So the task merges under its old acceptance.
  - D-15's per-work-unit rule is still met by the evidence above: cold, non-incremental, narrowed runs at the head, strict full-denominator score 100 % over each slice's mutants. That rests on Stryker's own mutant list, because the T-P2-94 enumerator does not exist yet.
  - For T-P2-107: the strict score of both slices is 36/36 and 25/25.
  - The file-level claim stays with the T-P2-69 attestation.
- baseline-only: n/a (no full gate run by the reviewer; the train runs it).
- train: ready

### 2026-12-03T00:48Z · wf37-train-3 · review → done
- full gate: train wf37-train-3, `pnpm check` on the stack top 9a2609a5 (main 74545b2b + T-P2-72 + T-P2-80) → exit 1, failures: the 3 KNOWN-FAILURE evaluate-decision.differential tests (baseline) and 1 load flake, `packages/cli/test/drt-gate.test.ts` "a request that never answers is div? (outside) …" (expected pass, got fail; 1-min load 36-44 during the gate), re-run alone per §11 rule 10 → 1 passed (load 10.40); neither task touches packages/cli or the DRT harness. Counts as baseline-only: green.
- R4: no carried task lists a regenerated artifact; nothing regenerated.
- Merged by the train (§9.1) in stack order T-P2-72, T-P2-80 with `git merge --ff-only`.
