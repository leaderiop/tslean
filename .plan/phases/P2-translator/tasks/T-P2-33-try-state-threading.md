---
id: T-P2-33
title: "Carry assignments to enclosing locals through `try` (narrow TSL-E505): a throw path that keeps the post-state"
phase: P2
lane: translate
status: in-progress
owner: wf10-impl-T-P2-33
claimed_at: 2026-11-30T05:06:54Z
size: M
priority: normal
depends_on: [T-P2-32]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/loops.test.ts"
  - "packages/translate/test/stmt.test.ts"
  - "packages/translate/test/switch-default-only.test.ts"
  - "packages/translate/test/fixtures/try-state/**"
  - "lean/TsLean/Loop.lean"
  - "lean/TsLean/Tests/Loop.lean"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: [ADR-EL-010]
evidence: []
ccr: CCR-EL-252
---

# T-P2-33 — `try` blocks that assign enclosing locals

> **Filed by:** T-P2-32 (omp-translate-32), 2026-09-29.

## Goal

`let r = 0; try { r = f() } catch { r = -1 }; return r` is translated exactly instead of refused `TSL-E505`.

## Why

T-P2-32 emits `try` as `TsLean.tryCatch (do …) (fun e => do …)` (and `tryFinally`): the body and the handler are separate `do` terms, which cannot assign the enclosing block's `let mut` locals, and on the throw path the state reached before the throw is lost (`try { r = 1; g() } catch { return r }` must return 1). T-P2-32 refuses any `try` that assigns an enclosing local (`TSL-E505`); this is common code.

## Deliverables

- A facade combinator that runs the body over an explicit state and keeps the state on a thrown exception (e.g. `tryCatchState : (σ → JsResult ε (α × σ)) → (ε → σ → JsResult ε (α × σ)) → σ → JsResult ε (α × σ)`, with the body's writes carried to the throw point by threading the state through every fallible step, or a `StateT`-over-`ExceptT` body), its monotonicity lemma, `#guard` tests.
- `stmt.ts`: `try` with carried locals (the `assignedOuterLocals` of the statement) threads them like `Loop.run` does; `TSL-E505` stays only for what the combinator cannot carry (record in EL-COMP-008, CCR).
- Node-vs-Lean rows in `packages/translate/test/loops.test.ts` (assignment before a throw, in the handler, in `finally`).

## Acceptance criteria

- [ ] the example above and a throw-after-assignment row agree with Node in the real compiler
- [ ] `pnpm check` exits 0
