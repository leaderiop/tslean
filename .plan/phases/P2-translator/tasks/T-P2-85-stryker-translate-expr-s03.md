---
id: T-P2-85
title: "Translate Stryker raise, expr.ts slice s03: `emitExprInner` arms `logic` up to `call` ≥ 80 (strict full-denominator, cold run)"
phase: P2
lane: translate
status: done
owner: wf40-impl-T-P2-85
claimed_at: "2026-12-03T06:52:01Z"
size: M
priority: normal
depends_on: [T-P2-72, T-P2-95]
human_gate: null
touches:
  - "packages/translate/test/mutation-expr-s03*.test.ts"
  - "packages/translate/test/fixtures/mutation-expr-s03*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-85 — expr.ts slice s03 reaches a mutation score ≥ 80

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> One of ten slices that replace T-P2-72's whole-file goal (re-plan 2026-12-02, orchestrator, owner standing instruction). Read T-P2-72's handoff (measured cost, the model test file `mutation-expr.test.ts`) and T-P2-65's.

## Goal

This slice of `packages/translate/src/expr.ts` reaches a **strict full-denominator** score ≥ 80 over the slice's mutants, measured by a **cold, non-incremental** narrowed run at the branch's own head (D-15). This is a work unit: its acceptance is progress evidence, not a claim about the file. The file and package claim comes only from T-P2-69's attestation.

Slice s03: from `case "logic": {` to the line before `case "call": {`. At main 29a2620c that is lines **483-638**, 284 mutants (Stryker's instrumenter count, static ones included). The anchors are the contract: re-derive the line range from them on your rebased tree, and cite it.

## Why

T-P2-72 measured 11.5 to 31 s per mutant at concurrency 4, so the whole of `expr.ts` (about 3,050 mutants) is 9 to 24 h of wall time, which no single session can run, fix and re-run. A slice of 284 mutants is about 54 to 147 min per run. Re-scoped by the owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15 (`.tasks/decisions/D-15-mutation-ledger.md`): slices stay as work units, but their scores do not add up to the file's. Stryker 10.1.1's `locationIncluded` mutates only nodes lying entirely inside a range, so **cut-spanning mutants belong to no slice**: at least the `emitExprInner` body `BlockStatement` (331-949 at 29a2620c), plus every other node crossing a slice boundary (T-P2-94 lists them). They are covered only by the T-P2-69 attestation. Slices are also scored at different commits while `expr.ts` keeps changing.

## Instructions

1. Re-derive the range from the anchors; run `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:<start>-<end> npx stryker run stryker.config.mjs` (never with `TSL_STRYKER_INCREMENTAL=1` for the final run) detached (nohup, exit file, wait with repeated foreground `timeout 540` polls) under the §14 load guard. Copy the JSON report to `.tmp/` in the worktree.
2. Kill survivors and no-coverage mutants in new in-process files `packages/translate/test/mutation-expr-s03*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-expr-s03*/`). Assert behaviour the spec or a model states, not the mutant's text. Do not spawn processes in them. Check each kill by applying the mutant alone and restoring the source (`git diff --quiet packages/translate/src`).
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

### 2026-12-10T21:05Z · wf40-impl-T-P2-85 (continued by wf44-impl-T-P2-85) · in-progress → review
- Continuation of the wf40 claim (owner and claimed_at kept, no re-claim). Rebased onto main 000069ec (only plan commits ahead; `git diff main -- packages/translate/src stryker.config.*` empty, so the 2026-12-03 runs' sources equal head's). Reports from before 2026-12-03 18:40 were reference only; the 2026-12-03 17:51Z cold run at dc194232 (98.73, 4 survivors) is superseded by the run below.
- Did: `packages/translate/test/mutation-expr-s03.test.ts` (in-process, no spawning; the slice s03 arms `logic`, `cond`, `field`), 40 tests in total across the three branch commits. This session added the case "`a ?? b` at a result typed through an alias of an option is `Logic.nullish`, the left operand lifted to the alias's carrier" (well-typed: `Nullish (Option (Option JsNum)) (Option JsNum)`; ECMA-262 §13.13.2 semantics).
- Range: anchors `case "logic": {` (543) to the line before `case "call": {` (725) → **543-724** on the rebased tree (316 mutants, instrumenter count; 284 at 29a2620c before expr.ts grew).
- Acceptance:
  - cold, non-incremental narrowed run (`env -u TSL_STRYKER_INCREMENTAL TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:543-724 npx stryker run stryker.config.mjs`, nohup + exit file) at head **844964a7741d2232fd50e27df33a4b50b0f8343f** (tree clean, `expr.ts` = HEAD's), start 2026-12-10T20:42:43Z at load 23.80 with 2 other Stryker runs (§14 cap: < 3, load ≤ 24), end 21:01:34Z, exit 0. **standard 99.05, strict full-denominator 99.05** (`fullDenominatorScore`, stryker.config.gate.mjs; no register entries apply): Killed 313, Survived 3, NoCoverage 0, Ignored 0 (no only-static mutant in the slice under the iterate profile), Timeout 0 (Hit-limit 0, time-based 0), CompileError/RuntimeError 0, missing 0. Report: `<worktree>/.tmp/cold2.json` (sha256 3e62c9cd…e8ae95), log `.tmp/cold2.log`, meta `.tmp/cold2.meta`. The load rose to ~43 during the run (other agents); no Timeout resulted.
  - `npx vitest run packages/translate` → exit 0, 149 files, 2848 passed (at 844964a7).
  - `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → empty (0 bytes).
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception: diff is a test file and this task file).
- Cheap gates (at 844964a7): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → exit 0 (644 tasks valid, 4 warnings: stale trackers on a branch, by design, and the T-P3-17/T-P6-33 active overlap, not this task's). No generator output can change (test-only diff); check-steps 71-76 have no changed input. Check-step 65 is a Stryker run; the cold run above is this task's mutation evidence.
- Pre-review gate: the only touched package is translate: `npx vitest run packages/translate` green (above). Vitest classification: the new test file spawns no process (in-process `translateOne`), so it is not a SPAWNING_TESTS entry.
- Implementer mutations (each applied alone with `scratchpad/.../apply-mutant.mjs`, source restored, `git diff --quiet packages/translate/src` checked):
  - 559:58 `expr.type.k === "option"` → `true` (optionNullish at any result) → killed by "a ?? b › at a result typed through an alias of an option is Logic.nullish…" (1 failed / 40).
  - 548:29 `optionRight = true` → survives; **not killed on purpose**. It differs only for an option left operand at an option result whose right operand is neither an option nor nil (hand-built TSIR: `o ?? n` or `o ?? pon` with `pon: ON` at `number | undefined`). There the source emits `TsLean.Logic.nullish o (fun () => …)` whose thunk returns an `Option`, ill-typed against `Nullish (Option α) α` (lean/TsLean/Logic.lean), while the mutant emits the correct `match`. A killing test would pin that defect. The real front end never builds the shape: extracting `type ON = number | undefined; (o: number | undefined, p: ON): number | undefined => o ?? p` and `(…): ON => o ?? p` (`ts-lean extract` then `translate`, `.tmp/s1probe/`) types `p` as a plain option and both emit `(match o with | some present_N => some present_N | none => p)`. Not registered as an equivalent (it is not equivalent on hand-built TSIR); it stays an undetected survivor in the score.
  - 562:31 `(op === "nullish" || op === "or")` → `true` (adds `&&`) → survives, **equivalent on every input probed**. The extra case is `&&` with an option left operand and a non-option result, which TypeScript never types (`a && b` with a nullable `a` is nullable). There `valueOperands` is true and `landed` is the left's own type, so `valueLogic` refuses with the same `TSL-E500` text the catch produces for the mutant's `TSL-E512` (probed: `o && n` at num / `ON` / str, `q && a` at bool, `os && s` at `OS`, `qn && n` with `none: null`: identical output).
  - 612:41 `resolve(expr.type).k === "option"` → `true` → survives, **equivalent on reachable inputs**. Both arms render `none` only when they are an option's absent value at the conditional's type (each arm is converted to the conditional's type at its flow site), so that type resolves to an option. Probed: undefined arms at `undef`, `void`, `null`, the alias `UN = undefined`, `ON`, `unknown`; option-literal arms at `undef`, `void`, `unknown`; a parameter named `none` (spelled `«none#0»`). None differs.
- Evidence: `.tmp/cold2.json` (cold run), `.tmp/probe-*.txt`, `.tmp/s1probe/` (worktree scratch, gitignored).
- Open: (observation for the orchestrator, not filed) `expr.ts` 548/559: on hand-built TSIR, `a ?? b` with an option `a`, an option result and a non-nullable `b` emits ill-typed `Logic.nullish`; the front end does not produce it (probe above). File a gap only if a front-end path to that TSIR shape appears.
- Next: reviewer §9 (merge train): re-run or confirm the cold run (sources at the merge head equal 844964a7's) and cite both scores; sample slice mutants.

### 2026-12-10T21:40Z · wf44-rev-T-P2-85 · review (approved (train))
- §9 step 1: diff `main...HEAD` = `packages/translate/test/mutation-expr-s03.test.ts` (new, 368 lines) + this task file; inside `touches`. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Test-only diff: no §7 exception (a)/(b), no generator output or check-step input changes, no regenerated artifact listed (R4: nothing to regenerate). The new file imports only `translateOne` (no `child_process`/spawn): not a SPAWNING_TESTS entry; `npx vitest run tests/vitest-projects.test.ts` → 7 passed.
- §9 step 2 (acceptance, re-run independently):
  - Cold run: not re-run; its sources equal head's. `cold2.json` embeds `expr.ts` byte-equal to the branch head's; `git diff --quiet 844964a7 HEAD -- packages stryker.config.mjs stryker.config.gate.mjs` → equal after the rebase too. Run at **844964a7741d2232fd50e27df33a4b50b0f8343f**, cold, non-incremental (`.tmp/cold2.meta`, exit 0). Independent enumeration `node scripts/mutation-enumerate.mjs --package translate --mutate packages/translate/src/expr.ts:543-724 --json` → 316 mutants (anchors re-derived: `case "logic": {` 543, `case "call": {` 725). `fullDenominatorScore(cold2.json, { enumerated: <that plan>, register: [] })` → **standard 99.05, strict 99.05**; Killed 313, Survived 3, NoCoverage 0, Ignored 0, Timeout 0 (Hit-limit 0, time-based 0), missing 0, extra 0, equivalent 0. `.plan/mutation-equivalents.json` has no `expr.ts` entry. ≥ 80: met.
  - `npx vitest run packages/translate` (rebased tree) → exit 0, 149 files, 2848 passed.
  - `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → 0 bytes.
  - `pnpm check` exits 0 → merge train (§9.1).
- §9 step 3 (independent probes):
  - Slice-mutant sample, 10 mutants killed in the report only by the new file, chosen by `sha256("T-P2-85"+id)` order, each applied alone to `expr.ts` and only `mutation-expr-s03.test.ts` run, source restored (`git diff --quiet packages/translate/src`): #82 BlockStatement 577 (4 failed), #64 572 (2), #260 697 (1), #210 664 (3), #226 680 (1), #149 626 (3), #110 610 (1), #206 663 (2), #63 572 (3), #302 713 (6). All 10 killed.
  - Test mutation: with the new alias test skipped, mutant #24 (559:58 `expr.type.k === "option"` → `true`) passes the file (39 passed, 1 skipped); with it, 1 failed. That test is the mutant's only killer in the file.
  - Survivors, checked with a throwaway in-process probe (deleted): #11 (548:29 `optionRight` → `true`): source `o ?? n` at an `Option` result (`n: num`, hand-built) → `TsLean.Logic.nullish o (fun () => (some n))` (ill-typed: the thunk returns an `Option`), mutant → `match o with | some present_1 => some present_1 | none => (some n)`. That confirms the implementer's account: a killing test would pin the defect. TypeScript types `o ?? n` with a non-nullable `n` as non-nullable, so the front end does not produce that shape. I agree with leaving it as an observation, unfiled. #32 (562:31) and #119 (612:41): same output as source on `o && n`@num, `q && a`@bool, `o && o`@num, and two-undefined-arm conditionals at num/bool. Equivalent on what I probed. All 3 are unregistered and counted undetected in the score above, as D-15 requires.
- Deviations judged: 316 vs 284 mutants is expected (expr.ts grew; anchors are the contract). Run start at load 23.80 respected the guard. Counting real stryker processes, not wait loops, for the cap is reasonable (pattern self-match). 3 deliberate survivors: accepted.
- §9 step 4 cheap gates (rebased tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → exit 0 (645 tasks valid, 4 warnings: active overlaps of other tasks, stale tracker on a branch by design). No check-step input changes.
- §9 step 5: rebased onto main 1497fc68 (only a plan commit ahead; clean). Pre-merge gate = translate suite + cheap gates above: green. Full gate deferred to the merge train. baseline-only: n/a (train runs it).
- Verdict: approved (train)
train: ready

### 2026-12-10T23:00Z · wf44-train-1 (merge train, §9.1) · review → done
- Boarded train wf44-train-1 (T-P2-85 alone), branch head 456b3e8e (based on 1497fc68), stacked onto `main` 3543e53b by cherry-pick: clean, no conflict. R4: the task lists no regenerated artifact; no regeneration commit.
- First gate: `pnpm check` on the stack top b54257a2 (over 3543e53b) → exit 0, "run-check: all steps passed"; vitest 14815 tests, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` baseline tests (load 20.85 at start).
- `main` moved during that gate to 04bdf86c (T-FLOW-37, touches `packages/translate/src` + tests: same package as this task), so §9.1 step 6 called for the full gate again: stack rebased cleanly onto 04bdf86c, `mutation-expr-s03.test.ts` → 40 passed.
- full gate: train wf44-train-1, `pnpm check` on the stack top a871e537 (over 04bdf86c) → exit 0, "run-check: all steps passed"; vitest 14821 tests, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` baseline tests only (load 11.13 at start). Counted baseline-only.
- `main` moved again during the second gate to cc686189 (T-P6-33: `packages/cli`, `scripts/`, `tests/census-generality.test.ts`, the census report; a T-PS-25 claim). No overlap with this task's package: stack rebased cleanly; re-ran what those commits can affect (§9 step 3): `pnpm typecheck:packages` → exit 0; `npx vitest run packages/translate packages/cli/test/verify.test.ts tests/census-generality.test.ts` → 152 files, 2939 passed; `node scripts/check-plan.mjs` → exit 0 (stale-tracker warnings on a branch, by design).
- Note for the cold-run evidence: T-FLOW-37 changed `packages/translate/src` (funs.ts, scope.ts, lean-names.ts), not `expr.ts`; the slice's sources (`expr.ts` 543-724) are unchanged since the cold run at 844964a7.
- `pnpm check` exits 0 → ticked from this train gate (baseline-only).
