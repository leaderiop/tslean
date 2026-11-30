---
id: T-P2-42
title: "Emitted Lean binds the result of an expression statement to an unused name: Lean warns in every build of generated code"
phase: P2
lane: translate
status: review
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
