---
id: T-P2-42
title: "Emitted Lean binds the result of an expression statement to an unused name: Lean warns in every build of generated code"
phase: P2
lane: translate
status: done
owner: wf14-impl-T-P2-42
claimed_at: 2026-11-30T09:43:38Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/discarded-expression-statement.test.ts"
  - "packages/translate/test/stmt.test.ts"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLean/Examples/EmittedLoops.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: [TSL-S2]
adrs: [ADR-EL-007]
evidence: []
ccr: null
---

# T-P2-42 — Unused monadic binders in emitted Lean

> **Filed by:** T-P2-35 (omp-lean-235), 2026-09-30.

## Goal

An expression statement whose value is discarded (`guard(i)`, `failWith(n)` as a statement) is emitted as `let _ ← …` (or `discard <| …`), so the generated Lean builds without `linter.unusedVariables` warnings.

## Why

`lake build TsLean.Examples` on `lean/TsLean/Examples/EmittedLoops.lean` (the translator's output for `packages/translate/test/fixtures/loops/input.ts`, T-P2-35) warns three times, e.g. `EmittedLoops.lean:95:16: Variable name failWith_10 is not explicitly referenced` (`catchShadow`) and `guard_52`, `guard_140` (`finallyThrows`, `tryInLoop`). The warnings are noise in every proof build over generated code and would break a `warningAsError` build. The behaviour is correct (the call still runs and its throw propagates); only the binder name is wrong.

## Deliverables

- `stmt.ts`/`expr.ts`: an expression statement's result is bound to `_`.
- A translator test that the emitted text of an expression statement contains no named unused binder.
- Regenerated `lean/TsLeanCorpus/**` (`scripts/gen-corpus-lean.mjs`) and `lean/TsLean/Examples/EmittedLoops.lean` (`node --experimental-strip-types scripts/gen-loop-examples.mjs`).

## Acceptance criteria

- [x] `~/.elan/bin/lake build TsLean.Examples 2>&1 | grep -c "not explicitly referenced"` → 0
- [x] the loop fixture's Node-vs-Lean rows still agree — `pnpm vitest run packages/translate/test/loops.test.ts` → pass
- [x] `pnpm check` exits 0

## Handoff log

### 2026-11-30T10:36Z · wf14-impl-T-P2-42 · in-progress → review
- Did: `stmt.ts` `discardedBindings`: an expression statement whose value is a name one of its own bindings binds (`let g_1 ← g n`, `let cond_3 ← if …`, `let x : T ← …`, `let x := …`) and that nothing else in the bindings reads has that binder rewritten to `_`; the binding still runs, in order (the call and its throw are the statement's effect). Any other value is left as it was. The fresh-name counter is unchanged, so every other emitted name (and `EmittedLoopProofs.lean`) is byte-stable. New `packages/translate/test/discarded-expression-statement.test.ts` (5 tests at `translateOne`: a discarded call, a discarded sum over a call (the call's binder is read and stays named), a discarded conditional (`let _ ← if …`), three discarded calls in order, a used call keeps its name; each also asserts no `let <name>` in the body is unreferenced). Regenerated `lean/TsLean/Examples/EmittedLoops.lean` (3 lines: `failWith_23`, `guard_80`, `guard_207` → `_`).
- Scope (§6.3), all in the claim commit 8c202d6c except the last: touches narrowed from `expr.ts` + `packages/translate/test/**` to `stmt.ts` + the new test file (expr.ts was not needed: a unit-result call already binds `_` there, expr.ts:1510), so only T-OUT-23/T-OUT-24 needed the V10 edge `depends_on: T-P2-42` (stmt.ts), not seven `.tasks` tasks; `packages/cli/test/golden/corpus.report.digest.json` added per R1/R3 since the Lean corpus is a report input. On the branch: `packages/translate/test/stmt.test.ts` added (commit 747520e8): two of its expectations spelled the discarded call's binder `let f_\d+ ←` and now expect `let _ ←`. No open `.tasks` task lists stmt.test.ts or a glob over it (checked; only `.plan` todo tasks, which V10 does not cover, and none is active).
- Regenerated artifacts: `gen-corpus-lean.mjs` rewrote 138 files byte-identical (no corpus function has a discarded expression statement with a named value), so `lean/TsLeanCorpus/**` and the digest did not change (the digest's whole file is unchanged, claims part included; `packages/cli/test/verify.test.ts` passed in the full run).
- Acceptance:
  - `~/.elan/bin/lake build TsLean.Examples 2>&1 | grep -c "not explicitly referenced"` → 0 (exit 0; before the change: 3, `EmittedLoops.lean:192:16 failWith_23`, `409:14 guard_80`, `994:20 guard_207`); `TsLean.Examples.EmittedLoops` and `EmittedLoopProofs` rebuilt in that run.
  - `pnpm vitest run packages/translate` → 94 files, 1090 tests pass after the stmt.test.ts update (first run: 2 failures, exactly the two stmt.test.ts binder expectations); loops.test.ts included.
  - `pnpm check` (full, detached, 09:51Z–10:34Z, worktree) → exit 0, "run-check: all steps passed"; the only failures are the 3 KNOWN-FAILURE `evaluate-decision.differential` tests. baseline-only: yes. Load at end 27.05 41.42 61.59.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → 547 tasks valid (2 warnings: both trackers stale on the branch, by design); `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 byte-identical; `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0 (Node checks of the proved statements agree); regenerating EmittedLoops.lean twice → same md5 (96d8657e…); `node scripts/check-lean-axioms.mjs TsLean` → clean.
- Mutations: (M0) `discardedBindings` returns the bindings unchanged → 4/5 new tests fail (the pre-fix red run, same result); (M2) the rewrite replaced by identity → 4/5 fail. (M1) the `reads.length !== 1` guard removed → SURVIVES (new test + stmt.test.ts + loops.test.ts, 36 pass): no emitter today returns a value name that another of its own bindings also reads; the guard is defensive (renaming a read name would be a loud Lean error, never a silent change). Reviewer may judge whether to keep it.
- `git diff --stat main...HEAD`: the task file, `EmittedLoops.lean`, `stmt.ts`, the new test, `stmt.test.ts` — all inside touches; no tracker edits.
- Open: none.

### 2026-11-30T11:10Z · wf14-rev-T-P2-42 · review → done
- Reviewer (different agent from wf14-impl-T-P2-42). Approved.
- Diff (§9.1): `stmt.ts` (`discardedBindings`, used only by the `expr` statement case), the new `discarded-expression-statement.test.ts`, `stmt.test.ts` (2 binder expectations), `EmittedLoops.lean` (3 lines: `failWith_23`, `guard_80`, `guard_207` → `_`), task file; all inside touches. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deliverables met (expr.ts not needed: a unit-result call already binds `_`). Deviations accepted: (1) claim-time narrowing done under the lock in plan commit 8c202d6c, `check-plan` clean; (2) `stmt.test.ts` added on the branch: no claimed/in-progress/review task in either root touches it or a glob over it (T-BLT-08, T-OUT-01, T-FLOW-05, T-CHK-36 are done; in-flight T-P0-48 merged, T-P3-16/T-PS-24/T-CHK-46/T-CHK-47/T-TRK-16/T-TRK-37/T-PS-09 do not touch translate files); (3) the nested `.lake/.lake` removal was local only, nothing committed. Nit (no bounce): the corpus and digest are listed in touches but stay byte-identical (R1 says a byte-identical task need not list them; harmless).
- Acceptance re-run (clean branch checkout, rebased onto main 8588c7c3):
  - `~/.elan/bin/lake build TsLean.Examples 2>&1 | grep -c "not explicitly referenced"` → 0 (build exit 0, "Build completed successfully (28 jobs)")
  - `pnpm vitest run packages/translate/test/discarded-expression-statement.test.ts packages/translate/test/stmt.test.ts packages/translate/test/loops.test.ts` → 3 files, 36 tests pass; `pnpm vitest run packages/translate` → 1090 pass
  - `pnpm check` (reviewer's single full run, detached, on the rebased tree) → exit 0, "run-check: all steps passed"; only failures: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (12086 passed, 3 failed of 12089). baseline-only: yes. Load at end 19.93 29.41 35.31.
- R4 after rebase: `gen-tsir-goldens.mjs` → 51 written, no diff; `gen-corpus-lean.mjs` → 138 written, no diff; `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → verdict pass, 586/586 PROVEN, digest unchanged, claims part (`verdict, steps, summary, register, theorems`) byte-identical to main (the side-effect `report.json` restored, not committed). `gen-loop-examples.mjs` twice → same md5 96d8657e…, `--check` exit 0.
- Mutations (stmt.ts, run against the new test + stmt.test.ts + loops.test.ts): KILLED M1 (rewrite disabled, 6 fail), M7 (rename binding 0 instead of the value's, 1 fail), M8 (call site reverted, 6 fail). SURVIVED, equivalent on every reachable input: M2 (`:=` form dropped), M3 (typed form not matched), M5 (replacement drops the type/arrow), M4 (reads guard removed), M9 (guard loosened), M6 (lookbehind without `.`), M10 (identifier check removed). Evidence of equivalence: an instrumented run logging every rewrite over the whole translate suite (1090 tests), `gen-corpus-lean` and `gen-loop-examples` recorded 3023 rewrites, all of the form `let <name> ← …` with exactly one read; the typed, `:=` and multi-read branches are defensive and never reached today. Any wrong rename there would be a loud Lean elaboration error, not a silent change.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 547 valid (2 stale-tracker warnings, by design); `gen-corpus-lean --check` → 138 byte-identical; `gen-tsir-goldens --check` → 51 byte-identical; `node scripts/check-lean-axioms.mjs TsLean` → clean.
- Main moved after the full run (to 4ce9cf56: T-TRK-37 `packages/cli/src/lean/toolchain.ts` + `oracle-build.test.ts`, T-PS-09 spec docs, plan commits; no translate file). Rebased and re-ran what those commits can affect: `gen-tsir-goldens --check` (51 identical), `gen-corpus-lean --check` (138 identical), `gen-loop-examples --check` exit 0, `pnpm typecheck:packages` 0, `node scripts/check-plan.mjs` 548 valid, `pnpm vitest run packages/cli/test/oracle-build.test.ts packages/cli/test/verify.test.ts` + the two translate files → 4 files, 88 pass (load 23.75).
- Main moved again before the merge (to 552cbf5b: T-TRK-16 `scripts/tsl-census.mjs`, `tests/tsl-census-readonly.test.ts`, one `SPAWNING_TESTS` line in `vitest.config.ts`; T-FLOW-35 filed; no translate or Lean file). Rebased; `node scripts/check-plan.mjs` 549 valid, `gen-tsir-goldens --check` / `gen-corpus-lean --check` identical, `pnpm typecheck:packages` 0, the two translate test files 25 pass.
