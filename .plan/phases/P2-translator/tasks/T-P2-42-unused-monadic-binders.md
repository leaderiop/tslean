---
id: T-P2-42
title: "Emitted Lean binds the result of an expression statement to an unused name: Lean warns in every build of generated code"
phase: P2
lane: translate
status: in-progress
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

- [ ] `~/.elan/bin/lake build TsLean.Examples 2>&1 | grep -c "not explicitly referenced"` → 0
- [ ] the loop fixture's Node-vs-Lean rows still agree — `pnpm vitest run packages/translate/test/loops.test.ts` → pass
- [ ] `pnpm check` exits 0
