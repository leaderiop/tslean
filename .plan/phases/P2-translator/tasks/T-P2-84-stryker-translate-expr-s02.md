---
id: T-P2-84
title: "Translate Stryker raise, expr.ts slice s02: `emitExprInner` up to `case \"logic\"` ≥ 80 (strict full-denominator, cold run)"
phase: P2
lane: translate
status: done
owner: wf39-impl-T-P2-84
claimed_at: 2026-12-03T11:33:27Z
size: M
priority: normal
depends_on: [T-P2-72, T-P2-95]
human_gate: null
touches:
  - "packages/translate/test/mutation-expr-s02*.test.ts"
  - "packages/translate/test/fixtures/mutation-expr-s02*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-84 — expr.ts slice s02 reaches a mutation score ≥ 80

> **Status:** `review` · **Size:** M · **Lane:** translate · **Priority:** normal
> One of ten slices that replace T-P2-72's whole-file goal (re-plan 2026-12-02, orchestrator, owner standing instruction). Read T-P2-72's handoff (measured cost, the model test file `mutation-expr.test.ts`) and T-P2-65's.

## Goal

This slice of `packages/translate/src/expr.ts` reaches a **strict full-denominator** score ≥ 80 over the slice's mutants, measured by a **cold, non-incremental** narrowed run at the branch's own head (D-15). This is a work unit: its acceptance is progress evidence, not a claim about the file. The file and package claim comes only from T-P2-69's attestation.

Slice s02: from `function emitExprInner` to the line before its `case "logic": {`. At main 29a2620c that is lines **331-482**, 281 mutants (Stryker's instrumenter count, static ones included). The anchors are the contract: re-derive the line range from them on your rebased tree, and cite it.

## Why

T-P2-72 measured 11.5 to 31 s per mutant at concurrency 4, so the whole of `expr.ts` (about 3,050 mutants) is 9 to 24 h of wall time, which no single session can run, fix and re-run. A slice of 281 mutants is about 54 to 145 min per run. Re-scoped by the owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15 (`.tasks/decisions/D-15-mutation-ledger.md`): slices stay as work units, but their scores do not add up to the file's. Stryker 10.1.1's `locationIncluded` mutates only nodes lying entirely inside a range, so **cut-spanning mutants belong to no slice**: at least the `emitExprInner` body `BlockStatement` (331-949 at 29a2620c), plus every other node crossing a slice boundary (T-P2-94 lists them). They are covered only by the T-P2-69 attestation. Slices are also scored at different commits while `expr.ts` keeps changing.

## Instructions

1. Re-derive the range from the anchors; run `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:<start>-<end> npx stryker run stryker.config.mjs` (never with `TSL_STRYKER_INCREMENTAL=1` for the final run) detached (nohup, exit file, wait with repeated foreground `timeout 540` polls) under the §14 load guard. Copy the JSON report to `.tmp/` in the worktree.
2. Kill survivors and no-coverage mutants in new in-process files `packages/translate/test/mutation-expr-s02*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-expr-s02*/`). Assert behaviour the spec or a model states, not the mutant's text. Do not spawn processes in them. Check each kill by applying the mutant alone and restoring the source (`git diff --quiet packages/translate/src`).
3. Re-run the narrowed slice once at the end, **cold** (no incremental file, `TSL_STRYKER_INCREMENTAL` unset) at the branch's head commit. Compute the strict full-denominator score with T-P2-95's `fullDenominatorScore`: Survived, NoCoverage, Ignored (static, under the iterate profile), missing, unregistered-equivalent and unconfirmed time-based Timeout mutants count as undetected. If the slice's only-static share makes 80 unreachable under the iterate profile, stop and report (§10): the audit profile (T-P2-100) measures those mutants, and the threshold is never lowered.
4. Timeouts: "Hit limit reached" counts as detected; a time-based Timeout counts as detected only if it times out again when re-run at 1-minute load ≤ 24 with `timeoutFactor` ×2 (record the re-run); otherwise it is undetected. Equivalent mutants count as undetected unless they are entries of the committed register `.plan/mutation-equivalents.json` (T-P2-109) that passed §9 review; a handoff-only equivalent never adjusts the score (above 2 % registered equivalents: stop and report, §10).

## Acceptance criteria

- [x] the final **cold, non-incremental** narrowed run of the slice at the branch's head reaches a strict full-denominator score ≥ 80 over the slice's mutants; cite the head commit, the range, the standard and the strict score, the Killed/Survived/NoCoverage/Ignored/Timeout (Hit-limit vs time-based) counts and the report path
- [x] the reviewer cites the cold run's commit and both scores (re-running it, or confirming its sources equal the head's)
- [x] `npx vitest run packages/translate` green
- [x] `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` is empty
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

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

### 2026-12-03T13:57Z · wf39-impl-T-P2-84 · claimed → in-progress → review
- Did: new in-process file `packages/translate/test/mutation-expr-s02.test.ts` (24 tests, spawns nothing: `support/translate-one.ts` only, so no `SPAWNING_TESTS` change; no fixtures were needed). Rules covered, each from the emitter's documented behaviour, not a mutant's text: the T-P2-38 thunk `fun () => f` for a module function of no parameter read as a value, and its three non-cases; `num` `ne` as the negation of the bound `strictEq`; `strConcat` of no part equals the literal `""`, a fallible ToString part is bound and lifted with `JsString.ofUtf16`, an `array` part refuses TSL-E500; `eq` with nil constants (ECMA-262 §7.2.14: two nils decide statically, also when the literal is recorded at an option type; `isNone` only against the option's own nil, on either side, negated; a narrowed local is read as the Lean option itself; a nil-typed value (`undef`, `void`, `null`) and a never-nullish value decide statically, the latter keeping its own binding; an opaque value is not decided); two options of different nils (match form, `JsNum.strictEq` for numbers, negation); same-nil options compare with `==`; a `typeofUnion` compares by constructor; a tuple on either side refuses TSL-E500; an option whose none is `both` is an internal error at the two eq guards (reached with a local declared at its payload, since the signature would otherwise refuse it first).
- Range: anchors `function emitExprInner` to the line before `case "logic": {`. At the claim base c9100f14 that was **331-489** (the task's 331-482 at 29a2620c had moved); after rebasing onto main d261bafa (T-P6-41 edited `expr.ts` above the slice) it is **384-542**, byte-identical to the old range (`diff` of the two slices is empty).
- Acceptance:
  - Baseline run (before the tests, base c9100f14, range 331-489, cold, committed config, concurrency 4): `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:331-489 npx stryker run stryker.config.mjs` → exit 1 (below break). 297 mutants: 213 Killed, 74 Survived, 10 NoCoverage, 0 Ignored, 0 Timeout; standard 71.72, strict 71.72. 74 min; load at start 20.26. Report: worktree `.tmp/run1.json`.
  - **Final cold run** at head **e7686ffb4c1d841693cfda8c30e5f749c1e0d1c9** (base main d261bafa), `TSL_STRYKER_INCREMENTAL` unset, no incremental file present: `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:384-542 npx stryker run stryker.config.mjs` → exit 0. 297 mutants: **292 Killed, 5 Survived, 0 NoCoverage, 0 Ignored (no only-static mutant in the slice), 0 Timeout (0 Hit-limit, 0 time-based)**, 0 missing, 0 equivalents (the register `.plan/mutation-equivalents.json` has no entry). `fullDenominatorScore` (stryker.config.gate.mjs, T-P2-95) → **standard 98.32, strict 98.32** (292/297). 46 min 52 s; load at start 18.47 22.00 23.99. Report: worktree `.tmp/cold.json` (copied from `.reports/tmp/stryker/translate/mutation.json`); its `files["packages/translate/src/expr.ts"].source` is byte-equal to `git show e7686ffb:packages/translate/src/expr.ts` (`cmp` exit 0). The only later branch commit is this handoff (task file only).
  - The 5 survivors (not registered, counted undetected): 486:35 / 487:35 `"eqx"`/`"eqy"` → `""`, 489:37 `"eq"` → `""`, 430:35 `"str"` → `""` (binder-name hints passed to `names.fresh`; the emitted binders stay distinct and bound, only their spelling changes), and 404:11 `name === ctx.lean.specResult` → `false` (the fall-through `narrow`/`ctx.lean.ref` spells the same identifier for that local). I did not find an observable behaviour that tells them apart and did not register them (D-15: a handoff-only equivalent adjusts nothing).
  - `npx vitest run packages/translate` → exit 0: 147 files, 2779 tests passed. A first run had 2 failing spawning files (`oracle.test.ts`, `oracle-post-state.test.ts`) with stderr `lean/TsLean/Fixpoint.lean:89:39: warning: if_pos has been deprecated`: my `cp -a .lake ./.lake` had nested the warm build under `.lake/.lake` (`.lake/config` is tracked), so Lake compiled the library cold. After moving the warm build into place, both passed alone and the whole suite passed (load 15.96 18.90 23.21). Environment, not the diff.
  - `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → 0 bytes.
  - `pnpm check` exits 0 → deferred to §9 step 5 (or the merge train §9.1).
- Each kill checked by hand: every non-Killed mutant of the baseline report applied alone to `src/expr.ts`, the new file run, the source restored (`.tmp/mutate.mjs`; `git diff --quiet packages/translate/src` exit 0 after): 79 of 84 killed, the 5 above survive (`.tmp/hand2.txt`).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` → exit 0, 643 tasks valid, 1 warning (the branch's stale tracker, by design); `npx vitest run packages/translate/test/mutation-expr-s02.test.ts` → 24 passed. Check-steps: none apply (a test-only diff: no refusal code, TSIR, translator output or Lean change). No generator output can change.
- Implementer mutations: the diff adds no guard, branch, refusal or fallback to the implementation; the mutation evidence for the new tests is the two Stryker runs and the hand-applied list above.
- Tree: 0e8eb403c0bce0049c29fc0a695418e73a6fa868 at e7686ffb; base main d261bafa.
- Baseline-only: n/a (no full check run by the implementer, §7).
- Regenerated artifacts: unchanged (none listed).
- Flakes: the two oracle files above (environment, passed alone; load 15.87 19.22 24.50).
- `git diff --stat main...HEAD` → this task file and `packages/translate/test/mutation-expr-s02.test.ts`, both inside `touches`. No tracker edits.
- Deviations: none. (The range in the Goal, 331-482 at 29a2620c, was re-derived from the anchors as the Goal says.)
- Open: none. Next: if main moves `expr.ts` again before the merge, re-derive the range from the anchors and confirm it byte-identical, or re-run once.


### 2026-12-03T14:10Z · wf39-rev-T-P2-84 · review → approved (train)
- Step 1 (diff): `git diff --stat main...HEAD` → the task file and `packages/translate/test/mutation-expr-s02.test.ts` only, both in `touches`; tracker diff `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → 0 bytes. The new file is in-process (imports `support/translate-one.ts` only, spawns nothing, no `SPAWNING_TESTS` change; `npx vitest run tests/vitest-projects.test.ts` → 7 passed). Tests assert emitter rules (thunk, `ne`, `strConcat`, ECMA-262 §7.2.14 nil/option equality, typeofUnion, tuple refusal, both-nil internal error), not mutant text. Deviations: none claimed; the range re-derivation is what the Goal asks for, and I reproduced it.
- Step 2 (acceptance, reproduced): anchors at head 4a38f13a: `function emitExprInner` at line 384, `case "logic": {` at 543 → range **384-542** (`git diff main -- packages/translate/src/expr.ts` empty, so the same at main d261bafa). Cold run: confirmed rather than re-run (acceptance line 2 allows it): `.tmp/cold.json` `files["packages/translate/src/expr.ts"].source` is byte-equal to `git show e7686ffb:packages/translate/src/expr.ts` and to the head's file (`cmp` exit 0 both); its mutants span lines 386-542 (inside the range), 297 total; `.tmp/cold.meta` records head e7686ffb and no incremental run. Recomputed with `fullDenominatorScore` (stryker.config.gate.mjs) and the committed register (`entries: []`): **standard 98.32, strict 98.32** (292/297), Killed 292, Survived 5, NoCoverage 0, Ignored 0, Timeout 0 (Hit-limit 0, time-based 0), missing 0, equivalent 0. Baseline `.tmp/run1.json` recomputed: 71.72 / 71.72 (213/297). Cold run's commit e7686ffb; the only later commit (4a38f13a) touches the task file only. `npx vitest run packages/translate` → exit 0, 147 files, 2779 tests (load 21.52 19.21 22.48).
- Step 3 (independent probes): source mutation: 16 baseline non-Killed mutants chosen by `sha256("T-P2-84" + id)`, re-located by +53 lines with the original text checked equal at each site, applied one at a time to `src/expr.ts` with the new file run (my own script in the reviewer scratch dir): 15 killed (ids 150, 241, 112, 195, 176, 79, 226, 233, 240, 124, 198, 182, 125, 59, 270), 1 survived: id 96 (`"str"` hint → `""`), one of the 5 survivors the implementer reported. Source restored (`git diff --quiet packages/translate/src` exit 0). Test mutation (throwaway copy of the new file, deleted after): thunk expectation dropped, `ne` negation dropped, `null === undefined` → true, `isNone` → `isSome`, typeofUnion match inverted, both-nil `toThrow` → `not.toThrow`: 6 of 6 killed. The 5 survivors are unregistered and counted undetected, as D-15 requires; the score clears 80 with them.
- Step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → front hygiene: ok; `node scripts/check-plan.mjs` → exit 0, 643 tasks valid, 1 warning (branch tracker stale, by design). No generator output can change; no check-step input changes (test-only diff).
- Step 5 (pre-merge gate): branch already on main d261bafa (`git merge-base --is-ancestor main HEAD`), no rebase needed. R4: no regenerated artifact listed. Pre-review gate = the translate suite and cheap gates above, green. Not a solo exception (normal priority, no §7 (a)/(b) path, not an exit task): full gate deferred to the merge train (§9.1); the "`pnpm check` exits 0" line stays for the train.
- Acceptance line 2 ticked from step 2 (cold run e7686ffb, standard 98.32, strict 98.32).
- baseline-only: n/a (no full check by the reviewer; train runs it).
- Verdict: approved (train)
train: ready

### 2026-12-03T15:30Z · wf39-train-1 · review → done
- full gate: train wf39-train-1, `pnpm check` exit 0 (run-check: all steps passed; vitest 14736 passed, 3 failed = the 3 baseline KNOWN-FAILURE `evaluate-decision.differential` tests, baseline-only) on stack top 3cdc7776 (tree equal to f4222ea2, base main d261bafa); load during the gate 7.67-16.33.
- Main moved during the gate (d261bafa → e60fee8b: T-P2-103 solo merge, touching the stryker vitest-runner patch, `package.json`, `pnpm-lock.yaml`, `stryker.config.vitest.mjs`, `tests/stryker-*.test.ts`; plus plan commits). No package the train touches (`git diff --stat d261bafa e60fee8b -- packages` empty; `expr.ts` unchanged, slice range 384-542 still valid). §9 step 3 rule: rebased onto e60fee8b, `pnpm install --offline --frozen-lockfile`, `pnpm typecheck:packages` → exit 0; `npx vitest run tests/stryker-coverage-copy.test.ts tests/stryker-lean-skip.test.ts tests/vitest-projects.test.ts packages/translate/test/mutation-expr-s02.test.ts` → 4 files, 54 passed; `node scripts/check-plan.mjs` → exit 0 (644 tasks valid). R4: no regenerated artifact listed.
